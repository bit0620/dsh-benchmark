export function intentF1(labels, examples) {
  const counts = new Map(labels.map(label => [label, { hits: 0, support: 0 }]))
  for (const { gold, predicted } of examples) {
    if (!counts.has(gold) || (predicted !== null && !counts.has(predicted))) throw new RangeError()
    counts.get(gold).support++
    if (predicted !== null) counts.get(predicted).support++
    if (predicted === gold) counts.get(gold).hits++
  }
  let hits = 0
  let support = 0
  const perLabel = [...counts.values()].map(row => {
    hits += row.hits
    support += row.support
    return row.support ? 2 * row.hits / row.support : 0
  })
  const macro = perLabel.reduce((sum, value) => sum + value, 0) / labels.length
  return { perLabel, macro, micro: support ? 2 * hits / support : 0 }
}
