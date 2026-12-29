export function encodeChat(messages, width, eos, pad) {
  const ids = []
  const targets = []
  for (const { role, tokens } of messages) {
    for (const id of [...tokens, eos]) {
      ids.push(id)
      targets.push(role === 'assistant' ? id : -100)
    }
  }
  const inputIds = ids.slice(-width)
  const labels = targets.slice(-width)
  const attentionMask = inputIds.map(() => 1)
  while (inputIds.length < width) {
    inputIds.push(pad)
    labels.push(-100)
    attentionMask.push(0)
  }
  return { inputIds, labels, attentionMask }
}
