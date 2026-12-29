import assert from 'node:assert/strict'
import test from 'node:test'
import { audit } from '../src/index.js'

const counts = (missing, nulls, wrongType, valid) => ({ missing, nulls, wrongType, valid })

test('literal keys, absent paths, zero, null and invalid types are distinct', () => {
  const column = value => ({ 'model.v2': [{ score: value }] })
  const rows = [column(0), column(null), column(false), column(42), column('0'),
    { 'model.v2': [] }, { 'model.v2': [null] }, { 'model.v2': { '0': { score: 1 } } },
    { model: { v2: [{ score: 10 }] } }, null]
  const original = structuredClone(rows)
  assert.deepEqual(audit(rows, ['model.v2', 0, 'score'], 'number'), counts(5, 1, 2, 2))
  assert.deepEqual(rows, original)
})

test('whole-row audits keep arrays and objects separate', () => {
  const rows = [[], [1], {}, null, '', false]
  assert.deepEqual(audit(rows, [], 'object'), counts(0, 1, 4, 1))
  assert.deepEqual(audit(rows, [], 'array'), counts(0, 1, 3, 2))
  assert.deepEqual(audit([], [], 'number'), counts(0, 0, 0, 0))
})

test('neither string indices nor inherited names act as own members', () => {
  const rows = [{ '0': '' }, ['no'], 'no', {}, { toString: false }]
  assert.deepEqual(audit(rows, ['0'], 'string'), counts(4, 0, 0, 1))
  assert.deepEqual(audit(rows, ['toString'], 'boolean'), counts(4, 0, 0, 1))
  assert.deepEqual(audit([{ x: null }], ['x', 'y'], 'boolean'), counts(1, 0, 0, 0))
})

test('a populated column can mix valid and wrongly typed entries', () => {
  assert.deepEqual(audit([{ x: 'ready' }, { x: 2 }], ['x'], 'string'), counts(0, 0, 1, 1))
})
