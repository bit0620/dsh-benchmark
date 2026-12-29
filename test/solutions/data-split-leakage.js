export function findLeaks(rows) {
  const parents = rows.map((_, i) => i)
  const sizes = rows.map(() => 1)
  function root(i) {
    while (i !== parents[i]) {
      parents[i] = parents[parents[i]]
      i = parents[i]
    }
    return i
  }
  function join(i, j) {
    let a = root(i)
    let b = root(j)
    if (a === b) return
    if (sizes[a] < sizes[b]) [a, b] = [b, a]
    parents[b] = a
    sizes[a] += sizes[b]
  }
  for (const key of ['source', 'fingerprint']) {
    const seen = new Map()
    rows.forEach((row, i) => {
      const value = row[key]
      if (value === null) return
      if (seen.has(value)) join(i, seen.get(value))
      else seen.set(value, i)
    })
  }
  const groups = new Map()
  rows.forEach((row, i) => {
    const component = root(i)
    if (!groups.has(component)) groups.set(component, { ids: [], splits: new Set() })
    const group = groups.get(component)
    group.ids.push(row.id)
    group.splits.add(row.split)
  })
  return [...groups.values()].filter(group => group.splits.size > 1).map(group => group.ids)
}
