import assert from 'node:assert/strict'
import test from 'node:test'
import { adjudicate } from '../src/index.js'

const vote = (item, rater, label) => ({ item, rater, label })

test('one vote per person, even after changing their mind', () => {
  const rows = [vote('q', 'a', 'yes'), vote('q', 'b', 'no'), vote('q', 'a', 'no'), vote('q', 'a', 'no')]
  const original = structuredClone(rows)
  assert.deepEqual(adjudicate(rows, 2), [{ item: 'q', votes: 2, label: 'no' }])
  assert.deepEqual(adjudicate(rows, 3), [{ item: 'q', votes: 2, label: null }])
  assert.deepEqual(rows, original)
})

test('tie or mere plurality is not enough', () => {
  const rows = ['A', 'B', 'C', 'A', 'D'].map((label, i) => vote('q', String(i), label))
  for (const n of [2, 3, 4, 5]) {
    assert.deepEqual(adjudicate(rows.slice(0, n), 1), [{ item: 'q', votes: n, label: null }])
  }
  assert.deepEqual(adjudicate([...rows.slice(0, 2), vote('q', '2', 'B')], 2), [
    { item: 'q', votes: 3, label: 'B' }
  ])
})

test('withdrawals preserve the position of items, including zero votes', () => {
  const rows = [vote('9', 'x', 'A'), vote('2', 'x', null), vote('9', 'x', null), vote('2', 'x', 'B')]
  assert.deepEqual(adjudicate(rows, 1), [
    { item: '9', votes: 0, label: null }, { item: '2', votes: 1, label: 'B' }
  ])
  assert.deepEqual(adjudicate([], 1), [])
})

test('two independent matching votes reach quorum', () => {
  const rows = [vote('q', 'a', 'A'), vote('q', 'b', 'A')]
  assert.deepEqual(adjudicate(rows, 2), [{ item: 'q', votes: 2, label: 'A' }])
})
