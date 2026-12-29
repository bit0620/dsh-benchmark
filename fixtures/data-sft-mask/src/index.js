export function encodeChat(messages, width, eos, pad) {
  const inputIds = messages.flatMap(m => m.tokens).concat(eos).slice(0, width)
  while (inputIds.length < width) inputIds.push(pad)
  return { inputIds, labels: inputIds.map(t => t === pad ? -100 : t), attentionMask: inputIds.map(t => Number(t !== pad)) }
}
