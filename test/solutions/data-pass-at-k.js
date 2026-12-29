export function passAtK(problems, k) {
  if (!Number.isInteger(k) || k < 1) throw new RangeError()
  let total = 0
  for (const { n, c } of problems) {
    if (!Number.isInteger(n) || !Number.isInteger(c) || n < k || n > 100000 || c < 0 || c > n) throw new RangeError()
    if (n - c < k) {
      total++
      continue
    }
    let missed = 1
    for (let i = 0; i < k; i++) missed *= (n - c - i) / (n - i)
    total += 1 - missed
  }
  return problems.length ? total / problems.length : null
}
