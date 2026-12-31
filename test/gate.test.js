import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { budgetViolations } from '../src/analysis.mjs'

test('budget gate fails closed on missing metrics and exceeds relative limits', () => {
  const row = (tokens, sampleMs) => ({
    total: 1, passed: 1, tokens,
    cases: [{ id: 'a', ok: true, samples: 1, passedSamples: 1, sampleMs }],
  })
  const base = row(1000, [100])
  const doubled = row(2000, [100])
  const slight = row(1050, [110])
  // No budgets configured -> always passes, even on a large jump.
  assert.deepEqual(budgetViolations(base, doubled, {}), [])
  // Tokens doubled while p95 is unchanged -> only the token budget is exceeded.
  const violations = budgetViolations(base, doubled, { maxTokenIncrease: 0.1, maxLatencyIncrease: 0.5 })
  assert.equal(violations.length, 1)
  assert.equal(violations[0].metric, 'tokens')
  assert.ok(Math.abs(violations[0].relative - 1) < 1e-9)
  // Both metrics within tolerance -> no violations.
  assert.deepEqual(budgetViolations(base, slight, { maxTokenIncrease: 0.1, maxLatencyIncrease: 0.5 }), [])
  // Missing token usage -> fail closed.
  assert.throws(() => budgetViolations(base, { cases: base.cases }, { maxTokenIncrease: 0.1 }), /token usage unavailable/)
  // Missing p95 latency -> fail closed.
  assert.throws(
    () => budgetViolations(base, row(1050, []), { maxLatencyIncrease: 0.1 }),
    /p95 latency unavailable/,
  )
})

test('gate detects an individual regression even when aggregate score is unchanged', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gate-check-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true, maxRetries: 3 }))
  const file = name => path.join(dir, name + '.json')
  const run = (strict = true) => spawnSync(process.execPath, [
    fileURLToPath(new URL('../scripts/compare-runs.mjs', import.meta.url)),
    ...(strict ? ['--gate'] : []), file('base'), file('next'),
  ], { encoding: 'utf8', windowsHide: true })
  const item = (id, ok) => ({ id, samples: 1, ok, passedSamples: Number(ok) })
  const report = {
    suiteSha256: 'abc', inputsSha256: 'def', repeat: 1,
    environment: { dsh: 'a', dshRegress: 'b', configuredTargets: [{ name: 'one', provider: 'p', model: 'm' }] },
    rows: [{ model: 'one', total: 2, passed: 1, ok: false, cases: [item('a', true), item('b', false)] }],
  }
  const save = data => fs.writeFile(file('next'), JSON.stringify(data))
  await fs.writeFile(file('base'), JSON.stringify(report))
  await save(report)
  assert.equal(run().status, 0)
  const candidate = structuredClone(report)
  candidate.rows[0].cases = [item('b', true), item('a', false)]
  await save(candidate)
  const alert = run()
  assert.equal(alert.status, 1)
  assert.match(alert.stdout, /a: pass -> fail/)
  assert.match(alert.stdout, /Regressions: 1/)
  assert.equal(run(false).status, 0)
  for (const change of [
    r => { r.rows = [] }, r => { r.environment.configuredTargets = [] },
    r => { r.rows[0].cases[0].samples = 2 }, r => { r.environment.dsh = 'unknown' },
    r => { r.rows[0].cases[0].failures = { auth: 1 } }, r => { r.inputsSha256 = 'drift' },
    r => { r.rows[0].dsh = 'different' }, r => { r.rows[0].envKeys = ['DSH_BIN'] },
    r => { r.rows[0].dsh = 'unknown' },
  ]) {
    const altered = structuredClone(candidate)
    change(altered)
    await save(altered)
    assert.equal(run().status, 2, String(change))
  }
})
