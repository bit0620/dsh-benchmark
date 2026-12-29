export function adjudicate(rows, quorum) {
  const items = new Map()
  for (const { item, label } of rows) {
    if (!items.has(item)) items.set(item, [])
    if (label !== null) items.get(item).push(label)
  }
  return [...items].map(([item, labels]) => ({
    item, votes: labels.length, label: labels.length >= quorum ? labels[0] : null,
  }))
}
