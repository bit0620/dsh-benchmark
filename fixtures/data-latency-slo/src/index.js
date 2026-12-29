export function latencyReport(rows, budgetMs) {
  const models = [...new Set(rows.map(row => row.model))]
  return models.map(model => {
    const group = rows.filter(r => r.model === model)
    const times = group.map(r => r.ms).sort()
    const successes = group.filter(r => r.status === 'ok').length
    return { model, requests: group.length, successes,
      p50: times[Math.floor(times.length / 2)], p95: times.at(-1),
      withinBudget: times.filter(t => t < budgetMs).length / successes }
  })
}
