export function retrieval(queries, k) {
  let evaluated = 0
  let hits = 0
  let ranks = 0
  let recalls = 0
  for (const { relevant, ranked } of queries) {
    const gold = new Set(relevant)
    if (!gold.size) continue
    evaluated++
    const prefix = ranked.slice(0, k)
    const first = prefix.findIndex(id => gold.has(id))
    if (first < 0) continue
    hits++
    ranks += 1 / (first + 1)
    recalls += new Set(prefix.filter(id => gold.has(id))).size / gold.size
  }
  const denominator = evaluated || 1
  return { evaluated, skipped: queries.length - evaluated, hitRate: hits / denominator,
    mrr: ranks / denominator, recall: recalls / denominator }
}
