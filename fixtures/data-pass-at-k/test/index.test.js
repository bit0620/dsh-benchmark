import assert from 'node:assert/strict'
import test from 'node:test'
import { passAtK } from '../src/index.js'

const near = (actual, expected) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-10)

test('without-replacement probability, weighted equally per prompt', () => {
  const problems = [{ n: 4, c: 2 }, { n: 10, c: 1 }]
  const original = structuredClone(problems)
  near(passAtK(problems, 2), (5 / 6 + 0.2) / 2)
  near(passAtK(problems, 1), 0.3)
  assert.deepEqual(problems, original)
})

test('guaranteed outcomes, large n, and empty input', () => {
  near(passAtK([{ n: 20, c: 0 }, { n: 3, c: 2 }], 2), 0.5)
  near(passAtK([{ n: 100000, c: 1 }], 40000), 0.4)
  near(passAtK([{ n: 3, c: 1 }], 3), 1)
  assert.equal(passAtK([], 2), null)
})

test('undersampled or malformed inputs raise an error', () => {
  for (const k of [0, -1, 1.5, '2']) assert.throws(() => passAtK([], k), RangeError)
  for (const [n, c] of [[3, 1], [5, -1], [5, 1.5], [6, 7], [5.1, 1], [5, NaN], [100001, 1]]) {
    assert.throws(() => passAtK([{ n: 10, c: 0 }, { n, c }], 4), RangeError)
  }
})

test('one random completion succeeds in proportion to the number correct', () => {
  near(passAtK([{ n: 8, c: 3 }], 1), 3 / 8)
})
