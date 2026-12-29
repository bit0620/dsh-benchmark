export function resume(steps, journal) {
  const latest = new Map()
  for (const row of journal) {
    if (!latest.has(row.id) || latest.get(row.id).seq < row.seq) latest.set(row.id, row)
  }
  for (const { id, kind } of steps) {
    const state = latest.get(id)?.event
    if (state === 'committed') continue
    if (!state || state === 'rolledBack') return { action: 'run', id }
    if (state === 'started' && kind === 'write') return { action: 'review', id }
    return { action: 'retry', id }
  }
  return { action: 'done', id: null }
}
