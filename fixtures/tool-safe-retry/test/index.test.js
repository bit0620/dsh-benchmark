import assert from 'node:assert/strict'
import test from 'node:test'
import { nextDelay } from '../src/index.js'

const delay = overrides => nextDelay({
  status: 503, operation: 'read', attempt: 1, remainingMs: 800, ...overrides,
})

test('only supported operations and transient failures', () => {
  for (const status of [429, 502, 503, 504]) assert.equal(delay({ status }), 100)
  for (const status of [200, 408, 500, 501]) assert.equal(delay({ status }), null)
  assert.equal(delay({ operation: 'unknown', key: 'ok' }), null)
})

test('unsafe writes never retry', () => {
  for (const key of [undefined, 4, null, '', '   ']) {
    assert.equal(delay({ operation: 'write', key }), null)
  }
  assert.equal(delay({ operation: 'write', key: 'job:2' }), 100)
})

test('count attempts, not additional retries', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(attempt => delay({ attempt })), [100, 200, 400, null, null])
})

test('the fourth call exhausts the attempt limit even with spare time', () => {
  // An 800 ms backoff fits in this budget, so only the call cap can stop it.
  const room = { remainingMs: 2000 }
  assert.equal(delay({ ...room, attempt: 3 }), 400)
  assert.equal(delay({ ...room, attempt: 4 }), null)
  assert.equal(delay({ ...room, operation: 'write', key: 'job:3', attempt: 4 }), null)
})

test('honor the larger delay and retain a minimum time slice', () => {
  assert.equal(delay({ attempt: 2, retryAfterMs: 50 }), 200)
  assert.equal(delay({ retryAfterMs: 250.3, remainingMs: 301 }), 251)
  assert.equal(delay({ retryAfterMs: 250.3, remainingMs: 300 }), null)
  for (const retryAfterMs of [Infinity, NaN, -2, '200']) assert.equal(delay({ retryAfterMs }), 100)
})
