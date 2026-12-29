function overlap(candidate, ref) {
  const dp = Array(ref.length + 1).fill(0)
  for (const token of candidate) {
    let diagonal = 0
    for (let j = 1; j <= ref.length; j++) {
      const above = dp[j]
      dp[j] = token === ref[j - 1] ? diagonal + 1 : Math.max(above, dp[j - 1])
      diagonal = above
    }
  }
  return dp[ref.length]
}

export function bestRougeL(candidate, references) {
  let best = { index: null, score: 0 }
  references.forEach((ref, index) => {
    const score = 2 * overlap(candidate, ref) / (candidate.length + ref.length || 1)
    if (best.index === null || score > best.score) best = { index, score }
  })
  return best
}
