export function frames(chunks) {
  const text = Buffer.concat(chunks).toString('utf8')
  const output = []
  let lines = []
  for (const line of [...text.split(/\r?\n/), '']) {
    if (line === '') {
      if (!lines.length) continue
      const payload = lines.join('\n')
      if (payload === '[DONE]') break
      output.push(payload)
      lines = []
    } else if (line.startsWith('data:')) {
      lines.push(line.slice(5).replace(/^ /, ''))
    }
  }
  return output
}
