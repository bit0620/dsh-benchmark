import test from 'node:test'
import assert from 'node:assert/strict'
import { summarizeStream } from '../src/index.js'

const empty = { id: null, model: null, created: null, system_fingerprint: null, text: '', totalTokens: null }
const delta = content => ({ delta: { content } })

test('an annotation-only opening chunk does not lock in placeholder metadata', () => {
  const chunks = [
    { model: '', id: '', created: 0, choices: [] },
    { model: 'small', created: 1700, id: 'c2', choices: [delta('room')] },
    { choices: [delta(' 7')] },
    { choices: [], usage: { total_tokens: 18 } },
  ]
  assert.deepEqual(summarizeStream(chunks), {
    ...empty, id: 'c2', model: 'small', created: 1700, text: 'room 7', totalTokens: 18,
  })
})

test('fields may arrive separately and later conflicts must not overwrite any valid value', () => {
  const chunks = Object.freeze([
    Object.freeze({ model: 'early', choices: [delta('a')] }),
    Object.freeze({ id: 'L', created: 3, choices: [delta('b'), delta('unused')] }),
    Object.freeze({ id: 'R', created: 4, model: 'late', system_fingerprint: 'fp-a' }),
    Object.freeze({ system_fingerprint: 'fp-b' }),
  ])
  const copy = structuredClone(chunks)
  assert.deepEqual(summarizeStream(chunks), {
    ...empty, id: 'L', model: 'early', created: 3, system_fingerprint: 'fp-a', text: 'ab',
  })
  assert.deepEqual(chunks, copy)
})

test('ignore invalid placeholders but preserve the spelling of meaningful strings', () => {
  assert.deepEqual(summarizeStream([
    { created: -1, id: '  ', model: 33, system_fingerprint: true },
    { created: 1.2 }, { created: 2 ** 53 }, { created: '1' },
    { created: 1, id: '  key ', model: 'm', system_fingerprint: 'fp' },
  ]), { ...empty, id: '  key ', model: 'm', created: 1, system_fingerprint: 'fp' })
})

test('content and cumulative usage do not require model metadata', () => {
  assert.deepEqual(summarizeStream([
    { usage: { total_tokens: 14 }, choices: [delta(null)] },
    { choices: [delta('字')] },
    { usage: { total_tokens: 0 } },
    { usage: null, choices: [{ delta: {} }] },
  ]), { ...empty, text: '字', totalTokens: 0 })
})

test('empty and metadata-only inputs preserve null defaults', () => {
  assert.deepEqual(summarizeStream([]), empty)
  assert.deepEqual(summarizeStream([{ created: 0, choices: [] }]), empty)
  assert.deepEqual(summarizeStream([{ id: 'A', model: 'model', created: 88 }]),
    { ...empty, id: 'A', model: 'model', created: 88 })
})
