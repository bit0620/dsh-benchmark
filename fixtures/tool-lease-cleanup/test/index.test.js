import assert from 'node:assert/strict'
import test from 'node:test'
import { withLeases } from '../src/index.js'

test('acquire in series, release in reverse order and await all releases', async () => {
  const trace = []
  const acquire = async name => {
    trace.push('start:' + name)
    await Promise.resolve()
    trace.push('got:' + name)
    return {
      value: name.toUpperCase(),
      async release() {
        trace.push('close:' + name)
        await Promise.resolve()
        trace.push('done:' + name)
      },
    }
  }
  const result = await withLeases(['a', 'b'], acquire, async values => {
    trace.push(values.join('+'))
    return 0
  })
  assert.equal(result, 0)
  assert.deepEqual(trace, ['start:a', 'got:a', 'start:b', 'got:b', 'A+B',
    'close:b', 'done:b', 'close:a', 'done:a'])
})

test('partial acquisition releases what succeeded and does not run work', async () => {
  const failure = new Error('capacity')
  const trace = []
  const acquire = async name => {
    trace.push(name)
    if (name === 'b') throw failure
    return { value: name, release: () => trace.push('release:' + name) }
  }
  await assert.rejects(withLeases(['a', 'b', 'c'], acquire, () => trace.push('work')),
    cause => cause === failure)
  assert.deepEqual(trace, ['a', 'b', 'release:a'])
})

test('continue cleanup after failures, preserving each original error', async () => {
  const errors = [new Error('work'), new Error('b'), new Error('a')]
  const acquire = name => ({
    value: name,
    release() {
      if (name === 'b') throw errors[1]
      return Promise.reject(errors[2])
    },
  })
  await assert.rejects(withLeases(['a', 'b'], acquire, () => { throw errors[0] }), cause => {
    assert.ok(cause instanceof AggregateError)
    assert.equal(cause.errors.length, 3)
    errors.forEach((error, i) => assert.equal(cause.errors[i], error))
    return true
  })
  await assert.rejects(withLeases(['a'], acquire, () => true), cause => cause === errors[2])
})

test('empty lease list and async work failure', async () => {
  assert.deepEqual(await withLeases([], () => assert.fail(), values => values), [])
  const failure = new Error('model unavailable')
  let closed = false
  const acquire = () => ({ value: 3, release() { closed = true } })
  await assert.rejects(withLeases(['x'], acquire, async () => { throw failure }), e => e === failure)
  assert.equal(closed, true)
})

test('a lease stays open for the entire asynchronous work callback', async () => {
  const trace = []
  const handle = { open: true }
  const acquire = () => ({
    value: handle,
    release() {
      handle.open = false
      trace.push('release')
    },
  })
  const result = await withLeases(['db'], acquire, async ([db]) => {
    trace.push('start')
    await Promise.resolve()
    assert.equal(db.open, true)
    trace.push('finished')
    return 'saved'
  })
  assert.equal(result, 'saved')
  assert.deepEqual(trace, ['start', 'finished', 'release'])
})
