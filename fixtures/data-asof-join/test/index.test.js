import assert from 'node:assert/strict'
import test from 'node:test'
import { lookup } from '../src/index.js'

const request = (at, key = 'chat') => ({ key, at })
const update = (at, value, key = 'chat') => ({ key, at, value })

test('never uses future data and includes the last valid second', () => {
  const requests = [request(9), request(2), request(5), request(6), request(10), request(5)]
  const updates = [update(10, 'new'), update(3, 'old')]
  const original = structuredClone({ requests, updates })
  assert.deepEqual(lookup(requests, updates, 2), [null, null, 'old', null, 'new', 'old'])
  assert.deepEqual({ requests, updates }, original)
})

test('same-second revisions use the last input value, including false and zero', () => {
  const updates = [update(7, 12), update(7, false, 'rank'), update(7, 0), update(4, 99)]
  const requests = [request(7), request(7, 'rank'), request(7, 'search'), request(8)]
  assert.deepEqual(lookup(requests, updates, 0), [0, false, null, null])
})

test('missing history and empty queries', () => {
  assert.deepEqual(lookup([request(5)], [], 8), [null])
  assert.deepEqual(lookup([], [update(1, '')], 2), [])
  assert.deepEqual(lookup([request(2)], [update(1, '')], 2), [''])
})

test('an exact timestamp hit returns the matching configuration', () => {
  assert.deepEqual(lookup([request(7)], [update(7, 'v2')], 0), ['v2'])
})
