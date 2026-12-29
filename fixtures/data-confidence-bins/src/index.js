export function calibrate(rows, count) {
  const bins = Array.from({ length: count }, (_, i) => {
    const group = rows.filter(r => Math.floor(r.confidence * count) === i)
    const size = group.length
    return { size, mean: group.reduce((s, r) => s + r.confidence, 0) / size,
      accuracy: group.filter(r => r.correct).length / size }
  })
  const ece = bins.reduce((s, b) => s + Math.abs(b.mean - b.accuracy), 0) / count
  return { bins, ece }
}
