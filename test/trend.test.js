import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeTrend } from '../scripts/trend.mjs'

test('trend detects new regression, persistent failure and recovery across runs', () => {
  const runs = [
    { rows: [{ model: 'm', cases: [{ id: 'a', ok: true }, { id: 'b', ok: false }, { id: 'c', ok: false }] }] },
    { rows: [{ model: 'm', cases: [{ id: 'a', ok: false }, { id: 'b', ok: false }, { id: 'c', ok: true }] }] },
    { rows: [{ model: 'm', cases: [{ id: 'a', ok: false }, { id: 'b', ok: true }, { id: 'c', ok: true }] }] },
  ]
  const [model] = analyzeTrend(runs, { recent: 2 })
  assert.deepEqual(model.newRegressions, ['a'])
  assert.deepEqual(model.persistentFailures, ['a'])
  assert.deepEqual(model.recovered, ['b'])
  assert.ok(!model.recovered.includes('c'))
})
