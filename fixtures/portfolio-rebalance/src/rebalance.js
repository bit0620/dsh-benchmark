/**
 * Compute integer-share rebalancing orders.
 *
 * All money is integer cents. See the task prompt for the exact rules; the
 * implementation here is a stub that returns an empty plan.
 *
 * @param {{cashCents: number, positions: Array<{symbol: string, shares: number}>}} portfolio
 * @param {Array<{symbol: string, weight: number}>} targets
 * @param {Record<string, number>} prices
 * @returns {{orders: Array<{symbol: string, side: 'buy' | 'sell', shares: number, priceCents: number, amountCents: number}>, cashCents: number, totalCents: number}}
 */
export function rebalance(portfolio, targets, prices) {
  return { orders: [], cashCents: 0, totalCents: 0 }
}