import assert from 'node:assert/strict'
import test from 'node:test'
import { coalesce } from '../src/index.js'

test('merge pending work, not completed entries', async () => {
  const count = new Map()
  const get = coalesce(async key => {
    count.set(key, (count.get(key) ?? 0) + 1)
    return key + count.get(key)
  })
  assert.deepEqual(await Promise.all([get('a'), get('a'), get('b')]), ['a1', 'a1', 'b1'])
  assert.equal(await get('a'), 'a2')
  assert.equal(count.get('b'), 1)
})

test('another key can finish while earlier work is open', async () => {
  let release
  const held = new Promise(resolve => { release = resolve })
  const get = coalesce(key => key === 'slow' ? held : 'ready')
  const first = get('slow')
  assert.equal(await get('fast'), 'ready')
  release('done')
  assert.equal(await first, 'done')
})

test('same rejection reaches each waiter, then a retry is free to succeed', async () => {
  const boom = new Error('temporary')
  let calls = 0
  const get = coalesce(async () => {
    if (++calls === 1) throw boom
    return 0
  })
  const outcomes = await Promise.allSettled([get('job'), get('job')])
  assert.equal(calls, 1)
  for (const outcome of outcomes) assert.equal(outcome.reason, boom)
  assert.equal(await get('job'), 0)
  assert.equal(calls, 2)
})

test('synchronous loader errors and independent instances', async () => {
  const a = coalesce(() => { throw new Error('sync') })
  const b = coalesce(() => false)
  await Promise.all([assert.rejects(a('x'), /sync/), assert.doesNotReject(b('x'))])
  assert.equal(await b('x'), false)
})
