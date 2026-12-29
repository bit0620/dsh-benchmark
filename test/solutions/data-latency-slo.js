export function latencyReport(rows, budgetMs) {
  const groups = new Map()
  for (const { model, status, ms } of rows) {
    if (!groups.has(model)) groups.set(model, { requests: 0, times: [], hits: 0 })
    const group = groups.get(model)
    group.requests++
    if (status !== 'ok') continue
    if (!Number.isFinite(ms) || ms < 0) throw new TypeError()
    group.times.push(ms)
    if (ms <= budgetMs) group.hits++
  }
  return [...groups].map(([model, { requests, times, hits }]) => {
    times.sort((a, b) => a - b)
    const successes = times.length
    const percentile = p => times[Math.ceil(p * successes / 100) - 1] ?? null
    return { model, requests, successes, p50: percentile(50), p95: percentile(95), withinBudget: hits / requests }
  })
}
