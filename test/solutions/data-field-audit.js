export function audit(rows, path, expected) {
  const counts = { missing: 0, nulls: 0, wrongType: 0, valid: 0 }
  records: for (let value of rows) {
    for (const key of path) {
      const container = typeof key === 'string'
        ? value !== null && typeof value === 'object' && !Array.isArray(value)
        : Array.isArray(value)
      if (!container || !Object.hasOwn(value, key)) {
        counts.missing++
        continue records
      }
      value = value[key]
    }
    if (value === null) counts.nulls++
    else if ((Array.isArray(value) ? 'array' : typeof value) === expected) counts.valid++
    else counts.wrongType++
  }
  return counts
}
