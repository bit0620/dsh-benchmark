import assert from 'node:assert/strict'
import test from 'node:test'
import { route } from '../src/router.js'

const models = [
  { name: 'wide', inputPerMTok: 1, outputPerMTok: 2, maxContext: 100000 },
  { name: 'cheap', inputPerMTok: 0.5, outputPerMTok: 1, maxContext: 20000 },
  { name: 'offline', inputPerMTok: 0.1, outputPerMTok: 0.2, maxContext: 100000, available: false },
]

test('chooses the cheapest available model that fits the context', () => {
  const result = route(models, { inputTokens: 10000, outputTokens: 5000 })
  assert.equal(result.name, 'cheap')
  assert.ok(Math.abs(result.costUsd - 0.01) < 1e-12)
})

test('honors context limits and availability', () => {
  const result = route(models, { inputTokens: 50000, outputTokens: 1000 })
  assert.equal(result.name, 'wide')
  assert.ok(Math.abs(result.costUsd - 0.052) < 1e-12)
})

test('breaks equal costs by name', () => {
  const tied = [
    { name: 'beta', inputPerMTok: 1, outputPerMTok: 1, maxContext: 1000 },
    { name: 'alpha', inputPerMTok: 1, outputPerMTok: 1, maxContext: 1000 },
  ]
  assert.equal(route(tied, { inputTokens: 1, outputTokens: 1 }).name, 'alpha')
})

test('throws when no model fits', () => {
  assert.throws(() => route(models, { inputTokens: 999999, outputTokens: 1 }), /no model/i)
})