export function frames(chunks) {
  const output = []
  for (const chunk of chunks) {
    const data = new TextDecoder().decode(chunk)
    for (const line of data.split('\n')) {
      if (line.startsWith('data:')) output.push(line.slice(5).trim())
    }
  }
  return output
}
