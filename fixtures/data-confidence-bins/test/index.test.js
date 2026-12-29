import assert from 'node:assert/strict'
import test from 'node:test'
import { calibrate } from '../src/index.js'

const row = (confidence, correct) => ({ confidence, correct })
const empty = { size: 0, mean: null, accuracy: null }

test('left-closed buckets include confidence 1 and preserve empty bins', () => {
  const rows = [row(0, false), row(0.25, true), row(1, true), row(0.75, false)]
  const original = structuredClone(rows)
  assert.deepEqual(calibrate(rows, 4), {
    bins: [{ size: 1, mean: 0, accuracy: 0 }, { size: 1, mean: 0.25, accuracy: 1 },
      empty, { size: 2, mean: 0.875, accuracy: 0.5 }], ece: 0.375
  })
  assert.deepEqual(rows, original)
})

test('ECE uses sample weights and takes the absolute gap after aggregation', () => {
  const rows = [row(0.25, true), row(0.5, true), row(1, false)]
  const score = calibrate(rows, 2)
  assert.ok(Math.abs(score.ece - 1.25 / 3) < 1e-12)
  assert.deepEqual(calibrate([], 2), { bins: [empty, empty], ece: 0 })
})

test('invalid observations cannot disappear from the metric', () => {
  for (const p of [-0.01, 1.1, Infinity, NaN, '0.2', null]) {
    assert.throws(() => calibrate([row(p, false)], 2), TypeError)
  }
  assert.throws(() => calibrate([row(0.1, 1)], 1), TypeError)
})

test('a single bin can be calibrated even when each forecast is uncertain', () => {
  assert.deepEqual(calibrate([row(0.5, true), row(0.5, false)], 1), {
    bins: [{ size: 2, mean: 0.5, accuracy: 0.5 }], ece: 0
  })
})
