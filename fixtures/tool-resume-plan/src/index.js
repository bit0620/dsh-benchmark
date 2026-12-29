export function resume(steps, journal) {
  const seen = new Set(journal.filter(row => row.event === 'committed').map(row => row.id))
  const next = steps.find(step => !seen.has(step.id))
  return next ? { action: 'run', id: next.id } : { action: 'done', id: null }
}
