export function readVote(value) {
  if (typeof value !== 'string') return null
  const text = value.trim().toLowerCase()
  const body = text.replace(/^[\s*_`"'“”‘’]+/u, '')
  const word = /^(yes|no)(_*)(?![\p{L}\p{N}_])/u.exec(body)
  if (!word) return null
  const prefix = text.slice(0, text.length - body.length)
  const opens = prefix.split('_').length - 1
  return word[2].length === opens ? word[1] : null
}

export function summarizeVotes(values) {
  let yes = 0
  let readable = 0
  const ignored = []
  for (const [i, value] of values.entries()) {
    const vote = readVote(value)
    if (vote === null) {
      if (ignored.length < 20) ignored.push(i + 1)
      continue
    }
    readable++
    if (vote === 'yes') yes++
  }
  if (!readable) throw new Error('no readable verdicts')
  return { yes, readable, share: yes / readable, ignored }
}
