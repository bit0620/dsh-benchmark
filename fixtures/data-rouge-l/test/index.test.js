import assert from 'node:assert/strict'
import test from 'node:test'
import { bestRougeL } from '../src/index.js'

test('token order and repeated words must respect position constraints', () => {
  const candidate = ['雨', '停', '雨']
  const references = [['雨', '雨', '停'], ['停', '雨', '雪', '雨']]
  const original = structuredClone({ candidate, references })
  assert.deepEqual(bestRougeL(candidate, references), { index: 0, score: 2 / 3 })
  assert.deepEqual({ candidate, references }, original)
  assert.deepEqual(bestRougeL(['a', 'a', 'a'], [['a']]), { index: 0, score: 0.5 })
})

test('gaps are legal and the best normalized score wins', () => {
  const candidate = ['a', 'b', 'c']
  const refs = [['a', 'b', 'c', 'd', 'e', 'f'], ['a', 'c'], ['a', 'b']]
  assert.deepEqual(bestRougeL(candidate, refs), { index: 1, score: 0.8 })
  assert.deepEqual(bestRougeL(['A'], [['a'], ['A']]), { index: 1, score: 1 })
})

test('empty reference set differs from a reference with no match', () => {
  assert.deepEqual(bestRougeL(['a'], []), { index: null, score: 0 })
  assert.deepEqual(bestRougeL([], [[], ['a']]), { index: 0, score: 0 })
  assert.deepEqual(bestRougeL(['x'], [['a'], ['b']]), { index: 0, score: 0 })
})

test('interleaved repeats need a global alignment', () => {
  const a = Array.from({ length: 400 }, (_, i) => String(i % 2))
  assert.deepEqual(bestRougeL(a, [[...a].reverse()]), { index: 0, score: 399 / 400 })
})

test('identical token sequences match perfectly', () => {
  assert.deepEqual(bestRougeL(['one', 'two'], [['one', 'two']]), { index: 0, score: 1 })
})
