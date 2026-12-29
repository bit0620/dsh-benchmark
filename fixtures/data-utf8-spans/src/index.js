export function decodeSpans(text, ranges) {
  return ranges.map(([start, end]) => ({
    start, end, text: text.slice(start, end)
  }))
}
