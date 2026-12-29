import assert from 'node:assert/strict'
import test from 'node:test'
import { reconcile } from '../src/index.js'

const reserve = (id, tokens) => ({ type: 'reserve', id, tokens })
const settle = (id, tokens) => ({ type: 'settle', id, tokens })
const cancel = id => ({ type: 'cancel', id })

test('return unused credit and permit a previously rejected reservation', () => {
  const events = [reserve('a', 6), reserve('b', 5), settle('a', 3), reserve('b', 5)]
  const original = structuredClone(events)
  assert.deepEqual(reconcile(10, events), { available: 2, spent: 3, held: 5, rejected: [1] })
  assert.deepEqual(events, original)
})

test('cancellation releases credit without reopening the same id', () => {
  const events = [cancel('b'), reserve('b', 8), reserve('b', 2), cancel('b'), reserve('b', 1),
    settle('b', 1), reserve('c', 8), settle('c', 8), cancel('c')]
  assert.deepEqual(reconcile(8, events), { available: 0, spent: 8, held: 0, rejected: [0, 2, 4, 5, 8] })
})

test('overspending does not destroy a hold and settlement cannot repeat', () => {
  const events = [settle('x', 1), reserve('x', 4), settle('x', 6), settle('x', 2),
    settle('x', 2), reserve('x', 1)]
  assert.deepEqual(reconcile(6, events), { available: 4, spent: 2, held: 0, rejected: [0, 2, 4, 5] })
})

test('zero-sized holds are valid', () => {
  assert.deepEqual(reconcile(0, [reserve('z', 0), settle('z', 0), cancel('z')]),
    { available: 0, spent: 0, held: 0, rejected: [2] })
  assert.deepEqual(reconcile(12, []), { available: 12, spent: 0, held: 0, rejected: [] })
})

test('concurrent holds may fill the pool, and partial settlement frees only its own balance', () => {
  const events = [reserve('a', 6), reserve('b', 4), settle('a', 2)]
  assert.deepEqual(reconcile(10, events), { available: 4, spent: 2, held: 4, rejected: [] })
  assert.deepEqual(reconcile(10, [...events, reserve('c', 5), cancel('b')]),
    { available: 8, spent: 2, held: 0, rejected: [3] })
})
