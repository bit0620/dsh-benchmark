import assert from 'node:assert/strict'
import test from 'node:test'
import { reminder } from '../src/index.js'

test('defaults do not mutate input', () => {
  const input = { title: '  standup  ', delivery: {} }
  assert.deepEqual(reminder(input), {
    title: 'standup', delay: 10, delivery: { channel: 'chat', silent: true },
  })
  assert.deepEqual(input, { title: '  standup  ', delivery: {} })
})

test('preserve explicit zero and false', () => {
  const input = { title: '开始', delay: 0, delivery: { channel: 'email', silent: false } }
  assert.deepEqual(reminder(input), input)
  assert.equal(reminder({ title: 't', delay: 1440 }).delay, 1440)
})

test('reject invalid root, title and delay without coercion', () => {
  for (const input of [null, false, []]) assert.throws(() => reminder(input), /input/)
  for (const title of [null, ' ', 10]) assert.throws(() => reminder({ title }), /title/)
  assert.throws(() => reminder({}), /title/)
  for (const delay of ['30', null, 1.5, -1, 1441]) {
    assert.throws(() => reminder({ title: 't', delay }), /delay/)
  }
})

test('validate nested settings and report paths', () => {
  const send = delivery => reminder({ title: 't', delivery })
  for (const value of [null, [], 'chat']) assert.throws(() => send(value), /delivery/)
  assert.throws(() => send({ channel: 'Chat' }), /delivery[.]channel/)
  assert.throws(() => send({ channel: null }), /delivery[.]channel/)
  assert.throws(() => send({ silent: 0 }), /delivery[.]silent/)
  assert.throws(() => send({ unknown: false }), /delivery[.]unknown/)
  assert.throws(() => reminder({ title: 'x', repeat: 1 }), /repeat/)
})
