import assert from 'node:assert/strict'
import test from 'node:test'
import { decodeSpans } from '../src/index.js'

test('CJK, supplementary code points, and combining marks use distinct units', () => {
  const text = 'A中🥝e\u0301'
  const ranges = [[4, 8], [1, 8], [9, 11], [8, 11], [1, 8], [11, 11]]
  const original = structuredClone(ranges)
  assert.deepEqual(decodeSpans(text, ranges), [
    { start: 2, end: 4, text: '🥝' },
    { start: 1, end: 4, text: '中🥝' },
    { start: 5, end: 6, text: '\u0301' },
    { start: 4, end: 6, text: 'e\u0301' },
    { start: 1, end: 4, text: '中🥝' },
    { start: 6, end: 6, text: '' }
  ])
  assert.deepEqual(ranges, original)
})

test('partial code points, invalid types and invalid ranges do not disturb valid rows', () => {
  const ranges = [[0, 1], [1, 2], [-1, 0], [0, 2.5], [2, 0], [0, 4], ['0', 2], [0, 3]]
  assert.deepEqual(decodeSpans('é!', ranges), [
    null, null, null, null, null, null, null, { start: 0, end: 2, text: 'é!' }
  ])
})

test('an empty string still has a valid boundary at zero', () => {
  assert.deepEqual(decodeSpans('', [[0, 0], [0, 1]]), [{ start: 0, end: 0, text: '' }, null])
  assert.deepEqual(decodeSpans('query', []), [])
})

test('ASCII offsets coincide with JavaScript indices', () => {
  assert.deepEqual(decodeSpans('bot text', [[4, 8]]), [{ start: 4, end: 8, text: 'text' }])
})
