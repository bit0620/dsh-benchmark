import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { runBenchmark } from '../src/runner.mjs'

const fake = fileURLToPath(new URL('./fake-dsh-regress.mjs', import.meta.url))

/** A `dsh-regress` stand-in the runner can spawn on either platform. */
async function fakeBinary(root) {
  if (process.platform === 'win32') {
    const wrapper = path.join(root, 'fake-regress.cmd')
    await fs.writeFile(wrapper, `@node "${fake}" %*\r\n`, 'utf8')
    return wrapper
  }
  const wrapper = path.join(root, 'fake-regress.sh')
  await fs.writeFile(wrapper, `#!/bin/sh\nexec node "${fake}" "$@"\n`, 'utf8')
  await fs.chmod(wrapper, 0o755)
  return wrapper
}

async function workspace() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-benchmark-runner-'))
  await fs.writeFile(path.join(root, 'suite.yml'), 'name: smoke\ncases: [{id: hello, task: hello, checks: [{type: file_exists, path: hello}]}]\n', 'utf8')
  await fs.writeFile(
    path.join(root, 'models.json'),
    `${JSON.stringify([{ name: 'fake model', profile: 'headless' }], null, 2)}\n`,
    'utf8',
  )
  return root
}

test('runs the matrix through dsh-regress and writes both artifacts', async () => {
  const root = await workspace()
  const env = { ...process.env, DSH_REGRESS_BIN: await fakeBinary(root) }
  const lines = []

  const result = await runBenchmark({ cwd: root, env, log: line => lines.push(line) })

  assert.equal(result.dryRun, false)
  assert.equal(result.report.rows.length, 1)
  const row = result.report.rows[0]
  assert.equal(row.model, 'fake model')
  assert.equal(row.ok, true)
  assert.equal(row.passed, 1)
  assert.equal(row.total, 1)
  assert.equal(row.tokens, 300)
  assert.equal(row.timeouts, 0)
  assert.equal(row.dshRegress, '0.1.12')
  assert.equal(result.report.environment.dshRegress, '0.1.12')

  const results = JSON.parse(await fs.readFile(result.resultsPath, 'utf8'))
  assert.equal(results.benchmark, 'dsh-benchmark')
  assert.match(results.suiteSha256, /^[0-9a-f]{64}$/)

  const leaderboard = await fs.readFile(result.leaderboardPath, 'utf8')
  assert.match(leaderboard, /\| 1 \| fake model \| pass \| 1\/1 \(100%\) \|/)
  assert.ok(lines.some(line => line.includes('✔ 1/1')))
})

test('records a failed gate without throwing', async () => {
  const root = await workspace()
  const env = {
    ...process.env,
    DSH_REGRESS_BIN: await fakeBinary(root),
    FAKE_REGRESS_FAIL: '1',
  }

  const result = await runBenchmark({ cwd: root, env })

  const row = result.report.rows[0]
  assert.equal(row.ok, false)
  assert.equal(row.passed, 0)
  assert.deepEqual(row.failedCases, ['hello'])
  assert.match(result.leaderboard, /\| 1 \| fake model \| fail \| 0\/1 \(0%\) \|/)
})

test('refuses to run against the bundled example matrix', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-benchmark-runner-'))
  await fs.writeFile(path.join(root, 'suite.yml'), 'name: smoke\ncases: []\n', 'utf8')
  await assert.rejects(
    () => runBenchmark({ cwd: root, env: process.env }),
    /no models.json found/,
  )
})

test('reports an unresolvable suite', async () => {
  const root = await workspace()
  await assert.rejects(
    () => runBenchmark({ cwd: root, suite: 'missing-suite.yml', env: process.env }),
    /suite not found/,
  )
})
