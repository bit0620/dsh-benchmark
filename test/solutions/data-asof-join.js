export function lookup(requests, updates, maxAge) {
  const groups = new Map()
  for (const update of updates) {
    if (!groups.has(update.key)) groups.set(update.key, [])
    groups.get(update.key).push(update)
  }
  for (const list of groups.values()) list.sort((a, b) => a.at - b.at)
  return requests.map(({ key, at }) => {
    const list = groups.get(key) ?? []
    let lo = 0
    let hi = list.length
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2)
      if (list[mid].at <= at) lo = mid + 1
      else hi = mid
    }
    const latest = list[lo - 1]
    return latest && at - latest.at <= maxAge ? latest.value : null
  })
}
