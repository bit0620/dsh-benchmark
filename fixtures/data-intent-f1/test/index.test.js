import assert from 'node:assert/strict'
import test from 'node:test'
import { intentF1 } from '../src/index.js'

const pair = (gold, predicted) => ({ gold, predicted })
const near = (actual, expected) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-12)

test('abstention is a miss but not a false positive for an extra class', () => {
  const labels = ['B', 'A', 'C']
  const examples = [pair('A', 'A'), pair('A', null), pair('A', 'B'), pair('B', 'B')]
  const original = structuredClone({ labels, examples })
  const result = intentF1(labels, examples)
  assert.equal(result.perLabel.length, 3)
  near(result.perLabel[0], 2 / 3)
  near(result.perLabel[1], 1 / 2)
  near(result.perLabel[2], 0)
  near(result.macro, 7 / 18)
  near(result.micro, 4 / 7)
  assert.deepEqual({ labels, examples }, original)
})

test('empty, perfect, and completely incorrect classifiers', () => {
  const zero = { perLabel: [0, 0], macro: 0, micro: 0 }
  assert.deepEqual(intentF1(['x', 'y'], []), zero)
  assert.deepEqual(intentF1(['x', 'y'], [pair('x', 'y')]), zero)
  assert.deepEqual(intentF1(['x', 'y'], [pair('x', 'x')]), { perLabel: [1, 0], macro: 0.5, micro: 1 })
})

test('unknown labels must not silently lower or inflate scores', () => {
  for (const row of [pair('x', 'z'), pair('z', 'x'), pair(null, null), pair('x', undefined)]) {
    assert.throws(() => intentF1(['x'], [row]), RangeError)
  }
})

test('perfect predictions over the full label set', () => {
  const rows = [pair('x', 'x'), pair('y', 'y')]
  assert.deepEqual(intentF1(['x', 'y'], rows), { perLabel: [1, 1], macro: 1, micro: 1 })
})
