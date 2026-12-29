export function decodeCalls(events) {
  const calls = new Map()
  for (const { type, id, name, text } of events) {
    if (type === 'start') {
      if (calls.has(id)) throw new Error('protocol')
      calls.set(id, { id, name, parts: [] })
    } else if (type === 'delta' || type === 'end') {
      const row = calls.get(id)
      if (!row?.parts) throw new Error('protocol')
      if (type === 'delta') {
        row.parts.push(text)
        continue
      }
      try {
        const args = JSON.parse(row.parts.join(''))
        if (args === null || typeof args !== 'object' || Array.isArray(args)) {
          row.error = 'invalid arguments'
        } else row.args = args
      } catch {
        row.error = 'invalid arguments'
      }
      delete row.parts
    }
  }
  return [...calls.values()].map(row =>
    row.parts ? { id: row.id, name: row.name, error: 'incomplete' } : row)
}
