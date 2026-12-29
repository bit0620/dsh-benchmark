export function ready(jobs, limit) {
  const running = jobs.filter(job => job.state === 'running')
  const locked = new Set(running.map(job => job.lock).filter(Boolean))
  const done = new Set(jobs.filter(job => job.state === 'done').map(job => job.id))
  const pending = jobs.filter(job => job.state === 'waiting')
    .sort((a, b) => b.priority - a.priority)
  const result = []
  for (const job of pending) {
    if (running.length + result.length >= limit) break
    if (locked.has(job.lock) || !(job.needs ?? []).every(id => done.has(id))) continue
    if (job.lock) locked.add(job.lock)
    result.push(job.id)
  }
  return result
}
