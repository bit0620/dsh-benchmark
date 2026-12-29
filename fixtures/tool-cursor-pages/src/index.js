export async function collect(fetchPage, maxPages) {
  let cursor = null
  let pages = 0
  const items = []
  do {
    const page = await fetchPage(cursor)
    pages++
    items.push(...page.items)
    cursor = page.next
  } while (cursor && pages < maxPages)
  return { items, pages, stop: cursor ? 'limit' : 'end' }
}
