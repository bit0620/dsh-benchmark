import assert from 'node:assert/strict'
import test from 'node:test'
import { citations } from '../src/index.js'

const span = (start, end, quote, source = 'a') => ({ source, start, end, quote })
const docs = [{ id: 'a', text: 'abcdef' }, { id: 'b', text: 'abcdef' }]

test('astral characters take one position and combining marks remain separate', () => {
  const input = [{ id: 'a', text: '前🚀e\u0301后' }]
  const refs = [span(1, 2, '🚀'), span(2, 4, 'é'), span(2, 4, 'e\u0301'), span(4, 5, '后')]
  assert.deepEqual(citations(input, refs), { accepted: [0, 2, 3], rejected: [1] })
})

test('overlap is per source and resolved by candidate order', () => {
  const refs = [span(2, 4, 'cd'), span(1, 3, 'bc'), span(3, 6, 'def'),
    span(0, 6, 'abcdef'), span(2, 4, 'cd'), span(0, 2, 'ab'), span(4, 6, 'ef'),
    span(2, 4, 'cd', 'b')]
  const copy = structuredClone(refs)
  assert.deepEqual(citations(docs, refs), { accepted: [0, 5, 6, 7], rejected: [1, 2, 3, 4] })
  assert.deepEqual(refs, copy)
})

test('bounds are strict and invalid candidates do not claim ranges', () => {
  const refs = [span(-1, 6, 'f'), span(0, 7, 'abcdef'), span(2, 2, ''),
    span(0.5, 1, 'a'), span(0, 1, 'a', 'unknown'), span(0, 1, ' a '), span(0, 1, 'a')]
  assert.deepEqual(citations(docs, refs), { accepted: [6], rejected: [0, 1, 2, 3, 4, 5] })
  assert.deepEqual(citations(docs, []), { accepted: [], rejected: [] })
})
