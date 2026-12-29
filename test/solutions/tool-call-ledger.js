export function ledger(events) {
  const records = new Map()
  let orphanResults = 0
  let duplicates = 0
  for (const event of events) {
    const { type, id } = event
    if (type === 'call') {
      if (records.has(id)) duplicates++
      else records.set(id, { id, tool: event.tool, status: 'pending' })
    } else if (type === 'result') {
      const record = records.get(id)
      if (!record) orphanResults++
      else if (record.status !== 'pending') duplicates++
      else Object.assign(record, { status: event.ok ? 'ok' : 'error', value: event.value })
    }
  }
  return { calls: [...records.values()], orphanResults, duplicates }
}
