import assert from 'node:assert/strict'
import test from 'node:test'
import { frames } from '../src/index.js'

const bytes = value => new TextEncoder().encode(value)

test('events survive every byte boundary, including CRLF and UTF-8', () => {
  const body = bytes('data: 早安🚀\r\n\r\ndata: voilà\n\n')
  for (let i = 0; i <= body.length; i++) {
    assert.deepEqual(frames([body.slice(0, i), body.slice(i)]), ['早安🚀', 'voilà'])
  }
  assert.deepEqual(frames(Array.from(body, byte => Uint8Array.of(byte))), ['早安🚀', 'voilà'])
})

test('ignore metadata, preserve spaces and fold data lines', () => {
  const body = ':ping\nid:9\n\nevent: chunk\ndata:  a \n:skip\ndata:\tb\ndata: \n\n'
  assert.deepEqual(frames([bytes(body)]), [' a \n\tb\n'])
})

test('stop at exact sentinel only', () => {
  const body = 'data: [DONE] \n\ndata: [DONE]\ndata: x\n\ndata: [DONE]\n\ndata: later'
  assert.deepEqual(frames([bytes(body)]), ['[DONE] ', '[DONE]\nx'])
})

test('empty data still emits, trailing event need not end with a blank line', () => {
  assert.deepEqual(frames([]), [])
  assert.deepEqual(frames([bytes('data:\n\n\ndata:last')]), ['', 'last'])
})
