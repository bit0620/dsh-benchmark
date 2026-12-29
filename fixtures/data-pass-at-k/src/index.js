export function passAtK(problems, k) {
  const probabilities = problems.map(({ n, c }) => 1 - (1 - c / n) ** k)
  return probabilities.reduce((sum, x) => sum + x, 0) / probabilities.length
}
