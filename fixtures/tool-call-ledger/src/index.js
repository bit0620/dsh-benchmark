export function ledger(events) {
  const calls = []
  let orphanResults = 0
  for (const event of events) {
    if (event.type === 'call') calls.push({ id: event.id, tool: event.tool, status: 'pending' })
    if (event.type === 'result') {
      const current = calls.find(call => call.status === 'pending')
      if (!current) orphanResults++
      else Object.assign(current, { status: event.ok ? 'ok' : 'error', value: event.value })
    }
  }
  return { calls, orphanResults, duplicates: 0 }
}
