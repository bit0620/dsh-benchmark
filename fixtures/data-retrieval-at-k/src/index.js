export function retrieval(queries, k) {
  let hits = 0
  let total = 0
  for (const { relevant, ranked } of queries) {
    total += relevant.length
    hits += ranked.slice(0, k).filter(id => relevant.includes(id)).length
  }
  return { evaluated: queries.length, skipped: 0, hitRate: hits / queries.length, mrr: hits / total, recall: hits / total }
}
