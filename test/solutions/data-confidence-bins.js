export function calibrate(rows, count) {
  const totals = Array.from({ length: count }, () => ({ size: 0, sum: 0, hits: 0 }))
  for (const { confidence, correct } of rows) {
    if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1 || typeof correct !== 'boolean') {
      throw new TypeError()
    }
    const bin = totals[Math.min(count - 1, Math.floor(confidence * count))]
    bin.size++
    bin.sum += confidence
    if (correct) bin.hits++
  }
  let error = 0
  const bins = totals.map(({ size, sum, hits }) => {
    error += Math.abs(sum - hits)
    return { size, mean: size ? sum / size : null, accuracy: size ? hits / size : null }
  })
  return { bins, ece: rows.length ? error / rows.length : 0 }
}
