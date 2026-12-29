export function windowIds(messages, capacity, reserve) {
  const system = []
  const turns = []
  let left = capacity - reserve
  for (const message of messages) {
    if (message.role === 'system') {
      left -= message.tokens
      system.push(message.id)
    } else {
      if (message.role === 'user') turns.push({ ids: [], tokens: 0 })
      const turn = turns.at(-1)
      turn.ids.push(message.id)
      turn.tokens += message.tokens
    }
  }
  if (left < (turns.at(-1)?.tokens ?? 0)) throw new Error('budget')
  let start = turns.length
  while (start && turns[start - 1].tokens <= left) {
    left -= turns[--start].tokens
  }
  return system.concat(turns.slice(start).flatMap(turn => turn.ids))
}
