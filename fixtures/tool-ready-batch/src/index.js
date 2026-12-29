export function ready(jobs, limit) {
  return jobs.filter(job => job.state === 'waiting')
    .sort((a, b) => b.priority - a.priority)
    .slice(0, limit)
    .map(job => job.id)
}
