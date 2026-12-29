import assert from 'node:assert/strict'
import test from 'node:test'
import { latencyReport } from '../src/index.js'

const row = (model, status, ms) => ({ model, status, ms })

test('a timeout hurts service quality but is not a latency observation', () => {
  const rows = [row('z', 'ok', 100), row('b', 'error', null), row('z', 'timeout', 500),
    row('z', 'ok', 2), row('b', 'timeout', null), row('z', 'ok', 10), row('z', 'ok', 0)]
  const original = structuredClone(rows)
  assert.deepEqual(latencyReport(rows, 10), [
    { model: 'z', requests: 5, successes: 4, p50: 2, p95: 100, withinBudget: 3 / 5 },
    { model: 'b', requests: 2, successes: 0, p50: null, p95: null, withinBudget: 0 }
  ])
  assert.deepEqual(rows, original)
})

test('nearest rank at n=20 excludes the largest latency from p95', () => {
  const rows = Array.from({ length: 20 }, (_, i) => row('m', 'ok', 20 - i))
  assert.deepEqual(latencyReport(rows, 20), [
    { model: 'm', requests: 20, successes: 20, p50: 10, p95: 19, withinBudget: 1 }
  ])
  assert.deepEqual(latencyReport([], 10), [])
})

test('invalid times on successful calls cannot silently distort percentiles', () => {
  for (const ms of [-1, '1', NaN, Infinity, null]) {
    assert.throws(() => latencyReport([row('x', 'ok', ms)], 10), TypeError)
  }
})

test('one fast success sets both percentiles', () => {
  assert.deepEqual(latencyReport([row('a', 'ok', 10)], 50), [
    { model: 'a', requests: 1, successes: 1, p50: 10, p95: 10, withinBudget: 1 }
  ])
})
