export function adjudicate(rows, quorum) {
  const groups = new Map()
  for (const { item, rater, label } of rows) {
    if (!groups.has(item)) groups.set(item, new Map())
    const group = groups.get(item)
    if (label === null) group.delete(rater)
    else group.set(rater, label)
  }
  return [...groups].map(([item, group]) => {
    const votes = group.size
    const counts = new Map()
    for (const value of group.values()) counts.set(value, (counts.get(value) ?? 0) + 1)
    const majority = [...counts].find(([, n]) => 2 * n > votes)
    return { item, votes, label: votes >= quorum && majority ? majority[0] : null }
  })
}
