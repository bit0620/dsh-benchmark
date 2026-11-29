import assert from 'node:assert/strict'
import test from 'node:test'
import { retry } from '../src/retry.js'

const noSleep = async () => {}

test('retries until the operation succeeds', async () => {
  let calls = 0
  const result = await retry(async () => {
    calls += 1
    if (calls < 3) throw new Error('transient')
    return 'ok'
  }, { attempts: 4, baseDelayMs: 1, sleep: noSleep })

  assert.equal(result, 'ok')
  assert.equal(calls, 3)
})

test('stops after the attempt budget and rethrows the last error', async () => {
  let calls = 0
  await assert.rejects(
    () => retry(async () => {
      calls += 1
      throw new Error(`failure-${calls}`)
    }, { attempts: 2, baseDelayMs: 1, sleep: noSleep }),
    /failure-2/,
  )
  assert.equal(calls, 2)
})

test('passes the 1-based attempt number and waits between attempts', async () => {
  const seen = []
  const waits = []
  const result = await retry(async attempt => {
    seen.push(attempt)
    if (attempt < 3) throw new Error('again')
    return attempt
  }, {
    attempts: 3,
    baseDelayMs: 10,
    sleep: async ms => { waits.push(ms) },
  })

  assert.equal(result, 3)
  assert.deepEqual(seen, [1, 2, 3])
  assert.deepEqual(waits, [10, 20])
})