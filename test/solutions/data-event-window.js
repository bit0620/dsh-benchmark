export function keepEvents(rows, windowMs) {
  const last = new Map()
  const kept = []
  for (const row of [...rows].sort((a, b) => a.ms - b.ms)) {
    const key = JSON.stringify([row.user, row.action])
    if (last.has(key) && row.ms - last.get(key) < windowMs) continue
    last.set(key, row.ms)
    kept.push(row.id)
  }
  return kept
}
