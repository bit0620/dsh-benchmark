import assert from 'node:assert/strict'
import test from 'node:test'
import { mapLimit } from '../src/map-limit.js'

const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

test('never exceeds the concurrency limit and preserves input order', async () => {
  const items = Array.from({ length: 12 }, (_, index) => index)
  let active = 0
  let maxActive = 0

  const result = await mapLimit(items, 3, async (item, index) => {
    active += 1
    maxActive = Math.max(maxActive, active)
    await delay(5)
    active -= 1
    return { item, index }
  })

  assert.equal(maxActive, 3)
  assert.deepEqual(result, items.map((item, index) => ({ item, index })))
})

test('propagates a worker rejection and rejects an invalid limit', async () => {
  await assert.rejects(
    () => mapLimit([1, 2, 3], 2, async item => {
      if (item === 2) throw new Error('boom')
      return item
    }),
    /boom/,
  )
  await assert.rejects(() => mapLimit([], 0, async item => item), /limit/)
})