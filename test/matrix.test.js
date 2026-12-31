import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import test from 'node:test'
import { loadModels, PACKAGE_ROOT, runBenchmark } from '../src/runner.mjs'
import { inspectTargets, targetFromConfig } from '../src/profiles.mjs'
import { planSuite, prepareModel } from '../src/suites.mjs'
import { parse } from 'yaml'

const examples = path.join(PACKAGE_ROOT, 'models.matrix.example.json')
const fake = path.join(PACKAGE_ROOT, 'test/fake-dsh-regress.mjs')
const cli = path.join(PACKAGE_ROOT, 'run.mjs')
async function workspace(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bench-matrix-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true, maxRetries: 3 }))
  return dir
}

test('one CLI runs the installed regression engine without a global executable', async t => {
  const cwd = await workspace(t)
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([key]) => !['PATH', 'DSH_REGRESS_BIN'].includes(key.toUpperCase())))
  env.PATH = cwd
  const options = { cwd, env, encoding: 'utf8', windowsHide: true }
  const run = (...args) => spawnSync(process.execPath, [cli, 'regress', ...args], options)
  const version = run('--version')
  assert.equal(version.status, 0, version.stderr)
  assert.equal(version.stdout.trim(), 'dsh-regress 0.1.14')
  const init = run('init', 'my suite')
  assert.equal(init.status, 0, init.stderr)
  await fs.access(path.join(cwd, 'my suite', 'eval.yml'))
  assert.equal(run('run').status, 2)
  env.DSH_REGRESS_BIN = fake
  assert.equal(run('--version').stdout.trim(), '0.1.12')
})

test('packaged checkpoint dry run and gate are available outside the repository', async t => {
  const cwd = await workspace(t)
  const invoke = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', windowsHide: true })
  const plan = invoke('checkpoint', '--models', 'models.matrix.example.json', '--dir', 'new', '--dry-run')
  assert.equal(plan.status, 0, plan.stderr)
  assert.match(plan.stdout, /150 attempts/)
  assert.equal(invoke('gate').status, 2)
  assert.match(invoke('holdout').stderr, /usage:/)
  assert.match(invoke('dashboard').stderr, /usage:/)
  assert.deepEqual(await fs.readdir(cwd), [])
})

test('all is a stable 50-task plan and estimates attempts before starting', async t => {
  const cwd = await workspace(t)
  const input = { suite: 'all', cwd, dryRun: true, repeat: 3, models: examples }
  const run = await runBenchmark(input)
  assert.deepEqual([run.tasks, run.checks, run.plannedAttempts], [50, 167, 450])
  const part = await runBenchmark({ ...input, caseIds: 'bug-ray-batcher,data-intent-f1,tool-single-flight' })
  assert.deepEqual([part.tasks, part.checks, part.plannedAttempts], [3, 9, 27])
  assert.equal(part.suiteSha256, run.suiteSha256)
  assert.notEqual(part.inputsSha256, run.inputsSha256)
  assert.deepEqual(await fs.readdir(cwd), [])
  await assert.rejects(runBenchmark({ ...input, caseIds: 'unavailable' }), /unknown/)
  await assert.rejects(runBenchmark({ ...input, caseIds: 'bug-ray-batcher,bug-ray-batcher' }), /repeated/)
  await assert.rejects(runBenchmark({ ...input, dryRun: false }), /example/)
})

test('rejects conflicting overrides, invalid rates and colliding model output folders', async t => {
  const file = path.join(await workspace(t), 'models.json')
  for (const models of [[{ name: 'A B' }, { name: 'a-b' }], [{ name: 'A', args: ['--case', 'y'] }],
    [{ name: 'A', pricing: { inputPerMTok: -1, outputPerMTok: 0 } }], [{ name: 'A', profile: 1 }]]) {
    await fs.writeFile(file, JSON.stringify(models))
    await assert.rejects(loadModels(file))
  }
})

test('composed suite resolves fixture, patch and rates without modifying original files', async t => {
  const cwd = await workspace(t)
  const patch = path.join(cwd, 'model.yml')
  const price = { inputPerMTok: 0.5, outputPerMTok: 1.25 }
  const models = path.join(cwd, 'models.json')
  await fs.writeFile(patch, '[]')
  await fs.writeFile(models, JSON.stringify([{ name: 'A', patch: 'model.yml', pricing: price }]))
  const [model] = await loadModels(models)
  const plan = await planSuite('all', PACKAGE_ROOT, 'bug-ray-batcher')
  const file = await prepareModel(plan, 'all', model, cwd, { DSH_BIN: fake })
  const suite = parse(await fs.readFile(file, 'utf8'))
  assert.deepEqual(suite.dsh.args, ['--patch', patch])
  assert.deepEqual(suite.dsh.command, [process.execPath, fake])
  assert.deepEqual(suite.pricing, price)
  assert.equal(plan.suite.dsh.args, undefined)
  assert.equal(suite.cases.find(c => c.id === 'bug-ray-batcher').fixture, path.join(PACKAGE_ROOT, 'fixtures/bug-ray-batcher'))
})

test('verified model runs reject uninspected overrides only on selected tasks', async t => {
  const cwd = await workspace(t)
  const models = path.join(cwd, 'models.json')
  const file = path.join(cwd, 'suite.yml')
  const item = { id: 'one', task: 'hello', checks: [{ type: 'file_exists', path: 'out' }] }
  const cases = [item, { ...item, id: 'two', env: { TARGET: 'other' } }]
  const run = caseIds => runBenchmark({ cwd, caseIds, dryRun: true })
  await fs.writeFile(models, JSON.stringify([{ name: 'verified', expectedModel: 'test' }]))
  for (const dsh of [{ command: 'other' }, { args: ['--patch', 'other.yml'] }, { env: { TARGET: 'other' } }]) {
    await fs.writeFile(file, JSON.stringify({ dsh, cases }))
    await assert.rejects(run('one'), /model verification/)
  }
  await fs.writeFile(file, JSON.stringify({ dsh: { command: 'dsh', args: [], env: {} }, cases }))
  assert.equal((await run('one')).tasks, 1)
  await assert.rejects(run('two'), /model verification/)
  await fs.writeFile(models, JSON.stringify([{ name: 'ordinary' }]))
  assert.equal((await run()).tasks, 2)
})

test('verified rows record the DSH version used by their own environment', async t => {
  const cwd = await workspace(t)
  const binary = path.join(cwd, 'custom-dsh.mjs')
  await fs.writeFile(binary, [
    "if (process.argv.includes('--version')) console.log('custom-version')",
    "else console.log('- id: agent-default-model\\n  config: {model: test, provider: local}')",
  ].join('\n'))
  await fs.writeFile(path.join(cwd, 'suite.yml'), 'name: smoke\ncases: [{id: hello, task: hi, checks: [{type: file_exists, path: hello}]}]\n')
  await fs.writeFile(path.join(cwd, 'models.json'), JSON.stringify([
    { name: 'verified', expectedModel: 'test', env: { DSH_BIN: binary } },
  ]))
  const { report } = await runBenchmark({ cwd, env: { ...process.env, DSH_BIN: fake, DSH_REGRESS_BIN: fake } })
  assert.equal(report.environment.dsh, '0.1.12')
  assert.equal(report.rows[0].dsh, 'custom-version')
})

test('profile preflight only exposes literal identifiers and refuses mismatches', async () => {
  const dump = '- id: agent-default-model\n  config: {model: model-1, provider: local, key: PRIVATE}\n'
  const out = targetFromConfig(dump)
  assert.deepEqual(out, { provider: 'local', model: 'model-1' })
  assert.equal(targetFromConfig(dump + dump), null)
  assert.equal(targetFromConfig('invalid'), null)
  const probe = async () => ({ exitCode: 0, stdout: dump })
  await assert.rejects(inspectTargets([{ name: 'A', expectedModel: 'wrong' }], {}, probe), /mismatch/)
  await assert.rejects(inspectTargets([{ name: 'A', expectedProvider: 'wrong' }], {}, probe), /mismatch/)
  const result = await inspectTargets([{ name: 'A', expectedModel: 'model-1' }], {}, probe)
  assert.ok(!JSON.stringify(result).includes('PRIVATE'))
})

test('strict CLI separates measurement failure from invalid configuration and supports reanalysis', async t => {
  const cwd = await workspace(t)
  await fs.writeFile(path.join(cwd, 'suite.yml'), 'name: smoke\ncases: [{id: hello, tags: [api, smoke], task: hi, checks: [{type: file_exists, path: hello}]}]\n')
  await fs.writeFile(path.join(cwd, 'models.json'), JSON.stringify([{ name: 'A' }, { name: 'B' }, { name: 'C' }]))
  const env = { ...process.env, DSH_BIN: fake, DSH_REGRESS_BIN: fake, FAKE_REGRESS_FAIL: '1' }
  const options = { cwd, env, encoding: 'utf8', windowsHide: true }
  const strict = spawnSync(process.execPath, [cli, '--strict'], options)
  assert.equal(strict.status, 1, strict.stderr)
  const file = strict.stdout.match(/saved (.+)/)[1].trim()
  const result = JSON.parse(await fs.readFile(file))
  assert.equal(result.rows.length, 3)
  assert.equal(result.pairs.length, 3)
  assert.equal(result.rows[1].analysis.failures.command, 1)
  assert.equal(spawnSync(process.execPath, [cli, '--repeat'], options).status, 2)
  const next = spawnSync(process.execPath, [cli], { ...options, env: { ...env, DSH_REGRESS_BIN: path.join(cwd, 'missing.mjs') } })
  assert.equal(next.status, 2)
  assert.ok(!next.stdout.includes('Cannot find module'))
  const analysis = path.join(PACKAGE_ROOT, 'scripts/analyze-run.mjs')
  await fs.mkdir(path.join(cwd, 'results/runs', result.runId, 'incomplete-runner'))
  execFileSync(process.execPath, [analysis, file], options)
  const copy = JSON.parse(await fs.readFile(path.join(path.dirname(file), 'analysis.json')))
  assert.deepEqual(copy.rows[0].cases, result.rows[0].cases)
  assert.deepEqual(copy.rows[0].cases[0].tags, ['api', 'smoke'])
  assert.deepEqual(copy.rows[0].analysis.segments, result.rows[0].analysis.segments)
  assert.deepEqual(JSON.parse(await fs.readFile(file)), result)

  const native = path.join(cwd, 'results/runs', result.runId, 'a', 'results.json')
  const detail = JSON.parse(await fs.readFile(native))
  detail.cases[0].tags = ['changed']
  await fs.writeFile(native, JSON.stringify(detail))
  const conflict = spawnSync(process.execPath, [analysis, file], options)
  assert.equal(conflict.status, 1)
  assert.match(conflict.stderr, /tags disagree/)
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(path.dirname(file), 'analysis.json'))), copy)

  // Pre-segment summaries omitted tags. Native results can still restore them.
  const legacy = structuredClone(result)
  delete legacy.rows[0].cases[0].tags
  const legacyPath = path.join(path.dirname(file), 'legacy.json')
  await fs.writeFile(legacyPath, JSON.stringify(legacy))
  execFileSync(process.execPath, [analysis, legacyPath], options)
  const restored = JSON.parse(await fs.readFile(path.join(path.dirname(file), 'analysis.json')))
  assert.deepEqual(restored.rows[0].cases[0].tags, ['changed'])
})

test('rejects cross-run comparisons with different cases, versions, identities and repeats', async t => {
  const cwd = await workspace(t)
  const file = path.join(cwd, 'source.json')
  const other = path.join(cwd, 'candidate.json')
  const reference = {
    suiteSha256: 'same', inputsSha256: 'inputs', repeat: 2,
    environment: { configuredTargets: [{ name: 'A', provider: 'P', model: 'one' }] },
    rows: [{ model: 'A', profile: 'p', dshRegress: '0.1.14', total: 1, passed: 1, ok: true,
      cases: [{ id: 'a', ok: true, samples: 2, passedSamples: 2 }] }],
  }
  await fs.writeFile(file, JSON.stringify(reference))
  const diff = () => spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'scripts/compare-runs.mjs'), file, other],
    { cwd, windowsHide: true, encoding: 'utf8' })
  await fs.writeFile(other, JSON.stringify(reference))
  assert.equal(diff().status, 0)
  for (const change of [
    r => { r.rows[0].cases[0].id = 'b' }, r => { r.repeat = 3 },
    r => { r.rows[0].cases[0].skipped = true }, r => { r.rows[0].cases[0].samples = 1 },
    r => { r.rows[0].dshRegress = 'different' }, r => { r.inputsSha256 = 'changed' },
    r => { r.environment.configuredTargets[0].model = 'two' },
  ]) {
    const data = structuredClone(reference)
    change(data)
    await fs.writeFile(other, JSON.stringify(data))
    assert.notEqual(diff().status, 0)
  }
})
