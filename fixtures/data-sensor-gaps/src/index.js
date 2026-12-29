export function fillGaps(rows, maxSpan) {
  return rows.map((row, i) => row.value || rows[i - 1]?.value || null)
}
