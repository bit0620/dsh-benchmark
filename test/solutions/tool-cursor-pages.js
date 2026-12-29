export async function collect(fetchPage, maxPages) {
  const seen = new Set()
  const byId = new Map()
  let cursor = null
  let stop = 'limit'
  while (seen.size < maxPages) {
    seen.add(cursor)
    const { items, next } = await fetchPage(cursor)
    for (const item of items) {
      if (!byId.has(item.id)) byId.set(item.id, item)
    }
    if (next === null || seen.has(next)) {
      stop = next === null ? 'end' : 'cycle'
      break
    }
    cursor = next
  }
  return { items: [...byId.values()], pages: seen.size, stop }
}
