export function audit(rows, path, expected) {
  const counts = { missing: 0, nulls: 0, wrongType: 0, valid: 0 }
  for (const row of rows) {
    const value = path.reduce((parent, key) => parent?.[key], row)
    if (!value) counts.missing++
    else if (typeof value === expected) counts.valid++
    else counts.wrongType++
  }
  return counts
}
