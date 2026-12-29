import assert from 'node:assert/strict'
import test from 'node:test'
import { windowIds } from '../src/index.js'

const msg = (id, role, tokens) => ({ id, role, tokens })
const thread = [
  msg('s', 'system', 2), msg('policy', 'system', 1),
  msg('old', 'user', 1), msg('q', 'user', 4), msg('a', 'assistant', 1),
  msg('r', 'tool', 2), msg('last', 'user', 3),
]

test('drop whole turns, never leave a tool reply behind', () => {
  const snapshot = structuredClone(thread)
  assert.deepEqual(windowIds(thread, 13, 1), ['s', 'policy', 'last'])
  assert.deepEqual(windowIds(thread, 14, 1), ['s', 'policy', 'q', 'a', 'r', 'last'])
  assert.deepEqual(windowIds(thread, 15, 1), thread.map(m => m.id))
  assert.deepEqual(thread, snapshot)
})

test('throw when newest turn or mandatory systems exceed budget', () => {
  assert.throws(() => windowIds(thread, 6, 1), /budget/)
  assert.throws(() => windowIds([msg('u', 'user', 2), msg('a', 'assistant', 2)], 3, 0), /budget/)
  assert.throws(() => windowIds(thread.slice(0, 2), 2, 0), /budget/)
})

test('system-only history and empty turns budget', () => {
  assert.deepEqual(windowIds(thread.slice(0, 2), 3, 0), ['s', 'policy'])
  assert.deepEqual(windowIds([], 0, 0), [])
  assert.deepEqual(windowIds([msg('x', 'user', 0), msg('y', 'user', 0)], 0, 0), ['x', 'y'])
})
