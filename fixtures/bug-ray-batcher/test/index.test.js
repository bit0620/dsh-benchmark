import test from 'node:test'
import assert from 'node:assert/strict'
import { Batcher, ShufflingBatcher } from '../src/index.js'

const invalidSize = { name: 'RangeError', message: 'batchSize must be a positive safe integer' }

test('plain mode rejects nonpositive sizes before any rows are read', () => {
  for (const size of [0, -0, -1, -700]) {
    assert.throws(() => new Batcher(size), invalidSize)
  }
})

test('shuffle validates size before considering buffer capacity', () => {
  for (const size of [0, -3]) {
    assert.throws(() => new ShufflingBatcher(size, 128), invalidSize)
    assert.throws(() => new ShufflingBatcher(size, -1), invalidSize)
  }
})

test('preserve the integer restriction without coercing callers', () => {
  for (const value of ['2', 1.1, true, NaN, Infinity, 2 ** 53]) {
    assert.throws(() => new Batcher(value), invalidSize)
    assert.throws(() => new ShufflingBatcher(value, 9), invalidSize)
  }
})

test('a missing size means one copy of the block in plain mode only', () => {
  const rows = Object.freeze([1, 2, 3])
  for (const size of [null, undefined]) {
    const batcher = new Batcher(size)
    assert.equal(batcher.batchSize, null)
    assert.deepEqual(batcher.split([]), [])
    const chunks = batcher.split(rows)
    assert.deepEqual(chunks, [[1, 2, 3]])
    assert.notEqual(chunks[0], rows)
    assert.throws(() => new ShufflingBatcher(size, 8),
      { name: 'TypeError', message: 'shuffle needs batchSize' })
  }
})

test('one-row, partial and oversized batches keep each value in order', () => {
  const rows = Object.freeze(['a', 'b', 'c'])
  assert.deepEqual(new Batcher(1).split(rows), [['a'], ['b'], ['c']])
  assert.deepEqual(new Batcher(2).split(rows), [['a', 'b'], ['c']])
  assert.deepEqual(new Batcher(Number.MAX_SAFE_INTEGER).split(rows), [['a', 'b', 'c']])
  assert.deepEqual(new Batcher(9).split([]), [])
})

test('shuffle rounds up a small buffer but still rejects invalid capacities', () => {
  assert.equal(new ShufflingBatcher(1, 0).bufferSize, 1)
  assert.equal(new ShufflingBatcher(4, 1).bufferSize, 4)
  assert.equal(new ShufflingBatcher(3, 7).bufferSize, 7)
  assert.equal(new ShufflingBatcher(3, 7).batchSize, 3)
  for (const size of [-1, 1.4, null, undefined, Infinity, '4']) {
    assert.throws(() => new ShufflingBatcher(2, size), { name: 'RangeError', message: 'invalid bufferSize' })
  }
})
