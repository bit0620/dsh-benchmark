export function fillGaps(rows, maxSpan) {
  const values = rows.map(row => row.value)
  let left = -1
  for (let right = 0; right < rows.length; right++) {
    if (values[right] === null) continue
    if (left >= 0) {
      const span = rows[right].t - rows[left].t
      if (span <= maxSpan) {
        for (let i = left + 1; i < right; i++) {
          values[i] = values[left] + (values[right] - values[left]) * (rows[i].t - rows[left].t) / span
        }
      }
    }
    left = right
  }
  return values
}
