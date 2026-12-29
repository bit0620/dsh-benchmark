export function decodeSpans(text, ranges) {
  const units = new Map([[0, 0]])
  let bytes = 0
  let offset = 0
  for (const char of text) {
    bytes += Buffer.byteLength(char)
    offset += char.length
    units.set(bytes, offset)
  }
  return ranges.map(([a, b]) => {
    if (!units.has(a) || !units.has(b) || a > b) return null
    const start = units.get(a)
    const end = units.get(b)
    return { start, end, text: text.slice(start, end) }
  })
}
