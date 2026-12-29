import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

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
