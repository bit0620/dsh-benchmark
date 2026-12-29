export function intentF1(labels, examples) {
  const perLabel = labels.map(label => {
    const group = examples.filter(row => row.gold === label)
    return group.filter(row => row.predicted === label).length / group.length
  })
  const macro = perLabel.reduce((a, b) => a + b, 0) / labels.length
  return { perLabel, macro, micro: macro }
}
