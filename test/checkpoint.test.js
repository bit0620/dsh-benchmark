import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { runCheckpoint } from '../src/checkpoint.mjs'
import { PACKAGE_ROOT } from '../src/runner.mjs'

// Use the installed regression engine. Only its DSH child is a local stub.
async function workspace(t) {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'checkpoint-'))
  t.after(() => fs.rm(cwd, { recursive: true, force: true, maxRetries: 3 }))
  const dir = path.join(cwd, 'progress')
  const agent = path.join(cwd, 'offline.mjs')
  await fs.mkdir(path.join(cwd, 'sample'))
  await fs.writeFile(path.join(cwd, 'sample', 'data.txt'), 'original')
  await fs.writeFile(path.join(cwd, 'suite.yml'), [
    'name: checkpoint', 'dsh: {command: dsh, timeoutMs: 10000}', 'cases:',
    ...['good', 'bad', 'down', 'last'].map(id =>
      '  - {id: ' + id + ', ' + (id === 'good' ? 'tags: [api, smoke], ' : '') +
        'fixture: sample, task: ' + id + ', checks: [{type: file_exists, path: ok}]}'),
  ].join('\n'))
  await fs.writeFile(path.join(cwd, 'models.json'), JSON.stringify([
    { name: 'one', profile: 'first', patch: 'patch.yml', env: { FAKE_KEY: 'matrix-secret' } },
    { name: 'two', profile: 'second' },
  ]))
  await fs.writeFile(path.join(cwd, 'patch.yml'), '[]')
  await fs.writeFile(agent, [
    "import fs from 'node:fs'",
    "const argv = process.argv.slice(2), profile = argv[argv.indexOf('--profile') + 1]",
    "if (argv.includes('--version')) { console.log(process.env.STUB_VERSION || 'offline-1'); process.exit() }",
    "if (argv.includes('--dump-config')) {",
    "  console.log('- id: agent-default-model\\n  config: {provider: local, key: never-export, model: ' + (process.env.TARGET || profile) + '}')",
    '  process.exit()',
    '}',
    "let query = ''; for await (const chunk of process.stdin) query += chunk",
    'const id = query.trim()',
    "fs.appendFileSync(process.env.CALLS, profile + '-' + id + '\\n')",
    "if (process.env.DRIFT) fs.appendFileSync(process.env.DRIFT, '\\n')",
    "if (id === 'down' && process.env.OFFLINE) {",
    "  console.log(JSON.stringify({type:'final', reason:{kind:'error', error:{message:'quota exceeded'}}}))",
    '  process.exit(1)',
    '}',
    "if (id !== 'bad') fs.writeFileSync('ok', 'ok')",
    "console.log(JSON.stringify({type:'final',text:'finished'}))",
  ].join('\n'))
  const env = { ...process.env, DSH_BIN: agent, CALLS: path.join(cwd, 'calls.txt') }
  for (const key of ['DSH_REGRESS_BIN', 'OFFLINE', 'TARGET', 'STUB_VERSION', 'DRIFT']) delete env[key]
  const options = { cwd, dir, suite: 'suite.yml', models: 'models.json', env }
  return { cwd, dir, env, options }
}

test('checkpoint preflight rejects a case environment that can change the selected model', async t => {
  const { cwd, options } = await workspace(t)
  const file = path.join(cwd, 'suite.yml')
  const original = await fs.readFile(file, 'utf8')
  await fs.writeFile(file, original.replace('id: good,', 'id: good, env: {TARGET: other},'))
  await assert.rejects(runCheckpoint({ ...options, dryRun: true }), /model verification/)
})

test('dry planning needs no DSH, never creates a directory, and validates options', async t => {
  const { cwd, dir } = await workspace(t)
  const cmd = path.join(PACKAGE_ROOT, 'scripts/checkpoint.mjs')
  const args = [cmd, '--dir', dir, '--models', 'models.json', '--dry-run']
  const run = (...extra) => spawnSync(process.execPath, [...args, ...extra], {
    cwd, encoding: 'utf8', windowsHide: true, env: { ...process.env, DSH_BIN: 'missing-agent' },
  })
  const result = run('--repeat', '3')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /50 cases.*2 models.*300 attempts/)
  assert.equal(run('--repeat', '0').status, 2)
  assert.equal(run('--case', 'bad-id').status, 2)
  await assert.rejects(fs.stat(dir), { code: 'ENOENT' })
})

test('resume preserves both passes and failures, stops on service errors and rejects drift', async t => {
  const { cwd, dir, env, options } = await workspace(t)
  const calls = async () => (await fs.readFile(env.CALLS, 'utf8')).trim().split(/\r?\n/)
  const resume = (extra = {}) => runCheckpoint({ ...options, resume: true, ...extra })
  const first = await runCheckpoint({ ...options, env: { ...env, OFFLINE: '1' } })
  assert.equal(first.complete, false)
  assert.deepEqual(await calls(), ['first-good', 'second-good', 'first-bad', 'second-bad', 'first-down'])
  assert.deepEqual([first.passed, first.failed, first.pending], [2, 2, 4])
  await assert.rejects(runCheckpoint(options), /exist/)
  await assert.rejects(resume({ repeat: 2 }), /drift/)
  await assert.rejects(resume({ caseIds: 'good' }), /drift/)
  await assert.rejects(resume({ env: { ...env, TARGET: 'different' } }), /drift/)
  await assert.rejects(resume({ env: { ...env, STUB_VERSION: 'offline-2' } }), /drift/)
  for (const name of ['patch.yml', 'models.json', 'suite.yml', 'sample/data.txt']) {
    const file = path.join(cwd, name)
    const data = await fs.readFile(file)
    await fs.appendFile(file, '\n')
    await assert.rejects(resume(), /drift/)
    await fs.writeFile(file, data)
  }
  assert.equal((await calls()).length, 5)
  const done = await resume()
  assert.equal(done.complete, true)
  assert.deepEqual([done.passed, done.failed, done.pending], [6, 2, 0])
  assert.equal(done.jobs[4].attempts.length, 2)
  const expected = ['first-good', 'second-good', 'first-bad', 'second-bad', 'first-down',
    'first-down', 'second-down', 'first-last', 'second-last']
  assert.deepEqual(await calls(), expected)
  await resume()
  assert.deepEqual(await calls(), expected)
  for (const name of ['summary.json', 'summary.md', 'plan.json']) {
    const text = await fs.readFile(path.join(dir, name), 'utf8')
    assert.doesNotMatch(text, /never-export|matrix-secret/)
  }
  const report = path.join(dir, done.jobs[0].attempts[0].results)
  await fs.appendFile(report, '\n')
  await assert.rejects(resume(), /changed/)
  assert.deepEqual(await calls(), expected)
})

test('a second scheduler cannot use the same directory', async t => {
  const { dir, options } = await workspace(t)
  await fs.mkdir(dir)
  await fs.mkdir(path.join(dir, '.lock'))
  await assert.rejects(runCheckpoint({ ...options, resume: true }), /locked/)
  await assert.rejects(fs.stat(path.join(dir, 'summary.json')), { code: 'ENOENT' })
})

test('an unsealed completed job is recovered, but an empty interrupted job is retried', async t => {
  const { dir, options, env } = await workspace(t)
  const input = { ...options, repeat: 2, caseIds: 'good' }
  const controller = new AbortController()
  await assert.rejects(runCheckpoint({
    ...input, signal: controller.signal,
    log: line => { if (line.endsWith(' pass')) controller.abort() },
  }), { name: 'AbortError' })
  // Simulate interruption after the first report but before its receipt,
  // and a subsequent interruption before the second report was written.
  const receipt = path.join(dir, 'jobs', '000001-1', 'receipt.json')
  await fs.rename(receipt, receipt + '.tmp')
  const resultFile = path.join(dir, 'jobs', '000001-1', 'results.json')
  const saved = JSON.parse(await fs.readFile(resultFile, 'utf8'))
  assert.deepEqual(saved.rows[0].cases[0].tags, ['api', 'smoke'])
  saved.rows[0].cases[0].tags = ['other']
  await fs.writeFile(resultFile, JSON.stringify(saved))
  await assert.rejects(runCheckpoint({ ...input, resume: true }), /checkpoint drift/)
  // Reports from before segmented scoring did not record tags.
  delete saved.rows[0].cases[0].tags
  await fs.writeFile(resultFile, JSON.stringify(saved))
  await fs.mkdir(path.join(dir, 'jobs', '000002-1'))
  const summary = await runCheckpoint({ ...input, resume: true })
  assert.equal(summary.passed, 2)
  assert.equal(summary.jobs[0].attempts[0].passedSamples, 2)
  assert.deepEqual(summary.jobs[1].attempts.map(a => a.status), ['missing', 'pass'])
  assert.deepEqual((await fs.readFile(env.CALLS, 'utf8')).trim().split(/\r?\n/),
    ['first-good', 'first-good', 'second-good', 'second-good'])
})

test('a patch changed inside a job cannot be silently accepted after restoration', async t => {
  const { cwd, options, env } = await workspace(t)
  const patch = path.join(cwd, 'patch.yml')
  const input = { ...options, caseIds: 'good' }
  await assert.rejects(runCheckpoint({ ...input, env: { ...env, DRIFT: patch } }), /drift/)
  await fs.writeFile(patch, '[]')
  await assert.rejects(runCheckpoint({ ...input, resume: true }), /drift/)
  assert.equal((await fs.readFile(env.CALLS, 'utf8')).trim(), 'first-good')
})
