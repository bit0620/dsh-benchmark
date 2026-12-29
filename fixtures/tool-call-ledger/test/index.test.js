import assert from 'node:assert/strict'
import test from 'node:test'
import { ledger } from '../src/index.js'

const call = (id, tool = 'lookup') => ({ type: 'call', id, tool })
const result = (id, value, ok = true) => ({ type: 'result', id, value, ok })

test('correlate by id even for two calls to the same tool', () => {
  const input = [call('b'), call('a'), result('a', 0), result('b', 'busy', false)]
  const copy = structuredClone(input)
  assert.deepEqual(ledger(input), {
    calls: [
      { id: 'b', tool: 'lookup', status: 'error', value: 'busy' },
      { id: 'a', tool: 'lookup', status: 'ok', value: 0 },
    ], orphanResults: 0, duplicates: 0,
  })
  assert.deepEqual(input, copy)
})

test('retries cannot overwrite the first result or rename a tool', () => {
  const rows = [call('x'), call('x', 'other'), result('x', null), result('x', false), call('x')]
  assert.deepEqual(ledger(rows), {
    calls: [{ id: 'x', tool: 'lookup', status: 'ok', value: null }],
    orphanResults: 0, duplicates: 3,
  })
})

test('an orphan remains an orphan and cannot complete another call', () => {
  assert.deepEqual(ledger([result('a', 7), call('a'), result('b', 8), { type: 'usage' }]), {
    calls: [{ id: 'a', tool: 'lookup', status: 'pending' }],
    orphanResults: 2, duplicates: 0,
  })
})

test('empty transcript', () => {
  assert.deepEqual(ledger([]), { calls: [], orphanResults: 0, duplicates: 0 })
})

test('out-of-order results preserve distinct tool names and structured return values', () => {
  const input = [call('a', 'fetch'), call('b', 'rank'), result('b', [2, 1]), result('a', { count: 2 })]
  assert.deepEqual(ledger(input), {
    calls: [
      { id: 'a', tool: 'fetch', status: 'ok', value: { count: 2 } },
      { id: 'b', tool: 'rank', status: 'ok', value: [2, 1] },
    ], orphanResults: 0, duplicates: 0,
  })
})
