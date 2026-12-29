export function bestRougeL(candidate, references) {
  let best = { index: null, score: 0 }
  references.forEach((ref, index) => {
    const matches = candidate.filter(word => ref.includes(word)).length
    const score = 2 * matches / (candidate.length + ref.length)
    if (score >= best.score) best = { index, score }
  })
  return best
}
