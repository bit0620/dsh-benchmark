import test from 'node:test'
import assert from 'node:assert/strict'

import { rebalance } from '../src/rebalance.js'

test('buys underweight targets and leaves the unallocated cash', () => {
  const plan = rebalance(
    { cashCents: 100000, positions: [{ symbol: 'AAA', shares: 10 }] },
    [{ symbol: 'AAA', weight: 0.4 }, { symbol: 'BBB', weight: 0.4 }],
    { AAA: 2500, BBB: 1000 },
  )

  assert.equal(plan.totalCents, 125000)
  assert.equal(plan.cashCents, 25000)
  assert.deepEqual(plan.orders, [
    { symbol: 'AAA', side: 'buy', shares: 10, priceCents: 2500, amountCents: 25000 },
    { symbol: 'BBB', side: 'buy', shares: 50, priceCents: 1000, amountCents: 50000 },
  ])
})

test('sells before buying and funds buys from the proceeds', () => {
  const plan = rebalance(
    { cashCents: 0, positions: [{ symbol: 'AAA', shares: 40 }] },
    [{ symbol: 'AAA', weight: 0.5 }, { symbol: 'BBB', weight: 0.3 }],
    { AAA: 2500, BBB: 1000 },
  )

  assert.equal(plan.totalCents, 100000)
  assert.equal(plan.cashCents, 20000)
  assert.deepEqual(plan.orders, [
    { symbol: 'AAA', side: 'sell', shares: 20, priceCents: 2500, amountCents: 50000 },
    { symbol: 'BBB', side: 'buy', shares: 30, priceCents: 1000, amountCents: 30000 },
  ])
})

test('rounds target values to the nearest cent before sizing shares', () => {
  const plan = rebalance(
    { cashCents: 10000, positions: [{ symbol: 'AAA', shares: 1 }] },
    [{ symbol: 'AAA', weight: 0.5 }],
    { AAA: 3333 },
  )

  assert.equal(plan.totalCents, 13333)
  assert.equal(plan.cashCents, 6667)
  assert.deepEqual(plan.orders, [
    { symbol: 'AAA', side: 'buy', shares: 1, priceCents: 3333, amountCents: 3333 },
  ])
})

test('liquidates a position that has no target weight', () => {
  const plan = rebalance(
    { cashCents: 500, positions: [{ symbol: 'AAA', shares: 2 }] },
    [{ symbol: 'BBB', weight: 0.5 }],
    { AAA: 1000, BBB: 2000 },
  )

  assert.equal(plan.totalCents, 2500)
  assert.equal(plan.cashCents, 2500)
  assert.deepEqual(plan.orders, [
    { symbol: 'AAA', side: 'sell', shares: 2, priceCents: 1000, amountCents: 2000 },
  ])
})

test('combines repeated positions in the same symbol', () => {
  const plan = rebalance(
    { cashCents: 5000, positions: [{ symbol: 'AAA', shares: 2 }, { symbol: 'AAA', shares: 3 }] },
    [{ symbol: 'AAA', weight: 1 }],
    { AAA: 1000 },
  )

  assert.equal(plan.totalCents, 10000)
  assert.equal(plan.cashCents, 0)
  assert.deepEqual(plan.orders, [
    { symbol: 'AAA', side: 'buy', shares: 5, priceCents: 1000, amountCents: 5000 },
  ])
})

test('rejects invalid target weights', () => {
  const portfolio = { cashCents: 0, positions: [{ symbol: 'AAA', shares: 1 }] }
  const prices = { AAA: 100, BBB: 100 }

  assert.throws(
    () => rebalance(portfolio, [{ symbol: 'AAA', weight: 0.6 }, { symbol: 'BBB', weight: 0.6 }], prices),
    /weights/,
  )
  assert.throws(
    () => rebalance(portfolio, [{ symbol: 'AAA', weight: -0.1 }], prices),
    /weights/,
  )
})

test('rejects duplicate targets and missing prices', () => {
  const portfolio = { cashCents: 0, positions: [{ symbol: 'AAA', shares: 1 }] }

  assert.throws(
    () => rebalance(portfolio, [{ symbol: 'AAA', weight: 0.2 }, { symbol: 'AAA', weight: 0.3 }], { AAA: 100 }),
    /duplicate target/,
  )
  assert.throws(
    () => rebalance(portfolio, [{ symbol: 'BBB', weight: 0.5 }], { AAA: 100 }),
    /missing price/,
  )
})

test('does not mutate its inputs and handles an empty portfolio', () => {
  const portfolio = { cashCents: 1000, positions: [{ symbol: 'AAA', shares: 2 }] }
  const targets = [{ symbol: 'AAA', weight: 0.5 }]
  const prices = { AAA: 500 }
  const snapshot = JSON.stringify({ portfolio, targets, prices })

  rebalance(portfolio, targets, prices)
  assert.equal(JSON.stringify({ portfolio, targets, prices }), snapshot)

  assert.deepEqual(rebalance({ cashCents: 0, positions: [] }, [], {}), {
    orders: [],
    cashCents: 0,
    totalCents: 0,
  })
})