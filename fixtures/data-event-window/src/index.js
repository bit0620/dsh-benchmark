export function keepEvents(rows, windowMs) {
  const last = new Map()
  return rows.sort((a, b) => a.ms - b.ms).filter(row => {
    const previous = last.get(row.action)
    last.set(row.action, row.ms)
    return previous === undefined || row.ms - previous > windowMs
  }).map(row => row.id)
}
