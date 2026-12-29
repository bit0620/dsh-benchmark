export function readVote(value) {
  if (typeof value !== 'string') return null
  const text = value.trim().toLowerCase()
  return text === 'yes' || text === 'no' ? text : null
}

export function summarizeVotes(values) {
  let yes = 0
  for (const value of values) {
    if (readVote(value) !== 'no') yes++
  }
  return { yes, readable: values.length, share: yes / values.length, ignored: [] }
}
