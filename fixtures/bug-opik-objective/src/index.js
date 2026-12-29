function getValue(scores, metricName) {
  if (typeof scores === 'number') return scores
  return scores.length ? Math.max(...scores.map(score => score.value)) : 0
}

export function choose(candidates, metricName) {
  let winner = null
  for (const candidate of candidates) {
    const score = getValue(candidate.scores, metricName)
    if (winner === null || score > winner.score) winner = { id: candidate.id, score }
  }
  return winner
}

// A server-side evaluator can only score rows with IDs. Locally supplied
// score lists may be reused if a row is anonymous.
export async function chooseWithEvaluator(candidates, metricName, evaluate) {
  const scored = []
  for (const candidate of candidates) {
    const scores = candidate.id === null ? candidate.scores : await evaluate(candidate.id)
    if (Array.isArray(scores) && !scores.some(row => row.name === metricName)) continue
    scored.push({ ...candidate, scores })
  }
  return choose(scored, metricName)
}
