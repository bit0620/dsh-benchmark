import assert from 'node:assert/strict'
import test from 'node:test'
import { decodeCalls } from '../src/index.js'

const start = id => ({ type: 'start', id, name: 'edit' })
const delta = (id, text) => ({ type: 'delta', id, text })
const end = id => ({ type: 'end', id })

test('interleaved deltas returned in start order', () => {
  const events = [start('b'), delta('b', '{"v"'), start('a'), { type: 'usage' },
    delta('a', '{}'), end('a'), delta('b', ':0}'), end('b')]
  const copy = structuredClone(events)
  assert.deepEqual(decodeCalls(events), [
    { id: 'b', name: 'edit', args: { v: 0 } },
    { id: 'a', name: 'edit', args: {} },
  ])
  assert.deepEqual(events, copy)
})

test('bad JSON and wrong types belong only to the broken call', () => {
  for (const bad of ['{', '[]', '1', 'null', '', '"text"']) {
    const events = [start('x'), delta('x', bad), end('x'), start('y'), delta('y', '{}'), end('y')]
    assert.deepEqual(decodeCalls(events), [
      { id: 'x', name: 'edit', error: 'invalid arguments' },
      { id: 'y', name: 'edit', args: {} },
    ])
  }
})

test('a valid fragment without end is incomplete', () => {
  assert.deepEqual(decodeCalls([start('i'), delta('i', '{}')]),
    [{ id: 'i', name: 'edit', error: 'incomplete' }])
  assert.deepEqual(decodeCalls([]), [])
})

test('the stream lifecycle is strict', () => {
  const closed = [start('x'), delta('x', '{}'), end('x')]
  for (const events of [[end('x')], [delta('x', '')], [start('x'), start('x')],
    [...closed, start('x')], [...closed, end('x')], [...closed, delta('x', ' ')]]) {
    assert.throws(() => decodeCalls(events), /protocol/)
  }
})

test('each interleaved call keeps its registered name even when another payload is malformed', () => {
  const events = [
    { type: 'start', id: 'a', name: 'search' }, delta('a', '{"query":'),
    { type: 'start', id: 'b', name: 'mail' }, delta('b', 'null'), end('b'),
    delta('a', '"maps"}'), end('a'),
  ]
  assert.deepEqual(decodeCalls(events), [
    { id: 'a', name: 'search', args: { query: 'maps' } },
    { id: 'b', name: 'mail', error: 'invalid arguments' },
  ])
})
