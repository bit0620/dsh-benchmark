import assert from 'node:assert/strict'
import test from 'node:test'
import { keepEvents } from '../src/index.js'

const event = (id, ms, user = 'reader', action = 'open') => ({ id, ms, user, action })

test('a burst of retries does not slide the original cutoff', () => {
  const rows = [event('c', 10), event('a', 0), event('b', 9), event('d', 19)]
  const original = structuredClone(rows)
  assert.deepEqual(keepEvents(rows, 10), ['a', 'c'])
  assert.deepEqual(rows, original)
})

test('user and action are independent even if they contain delimiters', () => {
  const rows = [
    event('a', 5, 'a:b', 'c'), event('b', 5, 'a', 'b:c'), event('c', 5, 'a', 'c'),
    event('d', 5, 'a:b', 'c'), event('e', 6, 'a', 'b:c')
  ]
  assert.deepEqual(keepEvents(rows, 3), ['a', 'b', 'c'])
})

test('zero disables suppression without disabling chronological ordering', () => {
  assert.deepEqual(keepEvents([event('z', 2), event('a', 1), event('b', 1)], 0), ['a', 'b', 'z'])
  assert.deepEqual(keepEvents([], 10), [])
})

test('a first impression and a later revisit are retained', () => {
  const rows = [event('first', 1), event('later', 80)]
  assert.deepEqual(keepEvents(rows, 30), ['first', 'later'])
})
