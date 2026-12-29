// Exercise the actual dsh-regress CLI and checks with inert, offline controls.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runBenchmark } from '../src/runner.mjs'

const cwd = await mkdtemp(path.join(tmpdir(), 'dsh-controls-'))
console.log('Offline controls: ' + cwd)
await writeFile(path.join(cwd, 'models.json'), JSON.stringify([{ name: 'untouched' }, { name: 'reference' }]))
const { report, rawDir } = await runBenchmark({
  suite: 'all', cwd, outDir: cwd, timeout: 10,
  env: { ...process.env, BENCH_CONTROL_DIR: cwd, DSH_BIN: fileURLToPath(new URL('./control-agent.mjs', import.meta.url)) },
})
const [negative, positive] = report.rows
for (const row of report.rows) {
  assert.ok(!row.error, row.error + ' — check DSH_REGRESS_BIN')
  assert.equal(row.total, 50)
  assert.equal(Object.keys(row.submissionSha256).length, 50)
  for (const c of row.cases) {
    const [digest] = row.submissionSha256[c.id]
    if (c.ok) assert.match(digest, /^[0-9a-f]{64}$/)
    else assert.equal(digest, null)
  }
  const result = JSON.parse(await readFile(path.join(rawDir, row.model, 'results.json'), 'utf8'))
  const attempts = result.cases.flatMap(c => c.attempts)
  assert.equal(attempts.length, 50)
  for (const a of attempts) {
    assert.equal(a.exitCode, 0, 'adapter failure in ' + row.model + ' — inspect stderr.log')
    assert.equal(a.timedOut, false)
    assert.equal(a.finalText, 'offline ' + row.model + ' fixture')
    assert.ok(a.checks.length > 0 && a.checks.every(c => !c.skipped && !c.timedOut))
  }
  const checks = attempts.flatMap(a => a.checks)
  assert.equal(checks.length, 167)
  assert.ok(checks.filter(c => c.type === 'file_sha256').every(c => c.ok))
  console.log(row.model + ': ' + row.passed + '/50 cases, ' + checks.filter(c => c.ok).length + '/167 checks')
}
assert.equal(negative.passed, 0)
assert.equal(positive.passed, 50, positive.failedCases.join(', '))
assert.equal(positive.ok, true)
assert.equal(report.environment.suiteChangedDuringRun, undefined)
console.log('All 50 negative and positive controls verified. No model was called.')
