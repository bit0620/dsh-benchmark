export function windowIds(messages, capacity, reserve) {
  let left = capacity - reserve
  const ids = []
  for (const message of messages.slice().reverse()) {
    if (message.tokens > left) continue
    left -= message.tokens
    ids.unshift(message.id)
  }
  return ids
}
