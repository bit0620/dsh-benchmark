export function decodeCalls(events) {
  const calls = []
  let current
  for (const event of events) {
    if (event.type === 'start') current = { id: event.id, name: event.name, text: '' }
    if (event.type === 'delta') current.text += event.text
    if (event.type === 'end') {
      const { id, name, text } = current
      let args
      try { args = JSON.parse(text) } catch { args = null }
      calls.push({ id, name, args })
    }
  }
  return calls
}
