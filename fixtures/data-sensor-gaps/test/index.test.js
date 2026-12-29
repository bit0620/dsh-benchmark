import assert from 'node:assert/strict'
import test from 'node:test'
import { fillGaps } from '../src/index.js'

const point = (t, value = null) => ({ t, value })

test('an irregularly sampled run uses elapsed time, not row positions', () => {
  const rows = [point(1, -2), point(2), point(6), point(9, 2)]
  const original = structuredClone(rows)
  assert.deepEqual(fillGaps(rows, 8), [-2, -1.5, 0.5, 2])
  assert.deepEqual(rows, original)
})

test('zero is a real reading and long gaps are left untouched', () => {
  const rows = [point(0), point(1, 8), point(2), point(3, 0), point(4), point(8, 7), point(9)]
  assert.deepEqual(fillGaps(rows, 2), [null, 8, 4, 0, null, 7, null])
  assert.deepEqual(fillGaps(rows, 0), rows.map(p => p.value))
})

test('no extrapolation or rounding', () => {
  assert.deepEqual(fillGaps([point(0), point(1)], 99), [null, null])
  assert.deepEqual(fillGaps([], 0), [])
  const values = fillGaps([point(0, 0), point(1), point(3, 1)], 3)
  assert.ok(Math.abs(values[1] - 1 / 3) < 1e-12)
})

test('a complete positive series is unchanged', () => {
  assert.deepEqual(fillGaps([point(2, 5), point(3, 12)], 9), [5, 12])
})
