import assert from 'node:assert/strict'
import test from 'node:test'
import { findLeaks } from '../src/index.js'

const row = (id, split, source, fingerprint) => ({ id, split, source, fingerprint })

test('a late bridge joins same-split records into one mixed component', () => {
  const rows = [
    row('z', 'eval', 'x', null), row('q', 'train', 'w', 'alpha'),
    row('a', 'train', 'other', 'shared'), row('p', 'eval', null, 'alpha'),
    row('u', 'train', 'other', 'b'), row('k', 'eval', 'x', 'shared')
  ]
  const original = structuredClone(rows)
  assert.deepEqual(findLeaks(rows), [['z', 'a', 'u', 'k'], ['q', 'p']])
  assert.deepEqual(rows, original)
})

test('ignore missing keys, different key kinds and single-split clusters', () => {
  const rows = [
    row('a', 'train', 'match', null), row('b', 'eval', null, 'match'),
    row('c', 'train', 'match', 'x'), row('d', 'eval', null, null)
  ]
  assert.deepEqual(findLeaks(rows), [])
  assert.deepEqual(findLeaks([]), [])
})

test('repeated links and cycles do not duplicate IDs', () => {
  const rows = [row('1', 'train', 's', 'x'), row('2', 'eval', 's', 'x'), row('3', 'eval', 's', 'x')]
  assert.deepEqual(findLeaks(rows), [['1', '2', '3']])
})

test('a long alternating chain forms a single group', () => {
  const rows = Array.from({ length: 2000 }, (_, i) =>
    row(String(i), i === 0 ? 'eval' : 'train', String(Math.floor(i / 2)), String(Math.ceil(i / 2))))
  assert.deepEqual(findLeaks(rows), [rows.map(r => r.id)])
})

test('an exact match across splits is a leak', () => {
  const rows = [row('left', 'train', 's', 'abc'), row('right', 'eval', 's', 'abc')]
  assert.deepEqual(findLeaks(rows), [['left', 'right']])
})
