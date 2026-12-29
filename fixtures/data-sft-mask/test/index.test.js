import assert from 'node:assert/strict'
import test from 'node:test'
import { encodeChat } from '../src/index.js'

const msg = (role, tokens) => ({ role, tokens })

test('supervise all assistant turns including their delimiters, but not tool output', () => {
  const messages = [msg('system', [3]), msg('user', [4]), msg('assistant', [0, 5]),
    msg('tool', [6]), msg('assistant', [])]
  const original = structuredClone(messages)
  assert.deepEqual(encodeChat(messages, 12, 9, 0), {
    inputIds: [3, 9, 4, 9, 0, 5, 9, 6, 9, 9, 0, 0],
    labels: [-100, -100, -100, -100, 0, 5, 9, -100, -100, 9, -100, -100],
    attentionMask: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0]
  })
  assert.deepEqual(messages, original)
})

test('truncate from the left even in the middle of a message', () => {
  const messages = [msg('user', [1]), msg('assistant', [2, 3, 9]), msg('user', [7])]
  assert.deepEqual(encodeChat(messages, 5, 9, 9), {
    inputIds: [3, 9, 9, 7, 9], labels: [3, 9, 9, -100, -100], attentionMask: [1, 1, 1, 1, 1]
  })
})

test('empty conversations and width one', () => {
  assert.deepEqual(encodeChat([], 2, 0, 7), { inputIds: [7, 7], labels: [-100, -100], attentionMask: [0, 0] })
  assert.deepEqual(encodeChat([msg('assistant', [4])], 1, 0, 0), {
    inputIds: [0], labels: [0], attentionMask: [1]
  })
})

test('a single assistant message filling the width is entirely trainable', () => {
  assert.deepEqual(encodeChat([msg('assistant', [4, 5])], 3, 9, 0), {
    inputIds: [4, 5, 9], labels: [4, 5, 9], attentionMask: [1, 1, 1]
  })
})
