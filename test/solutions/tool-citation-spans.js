export function citations(sources, candidates) {
  const documents = new Map(sources.map(doc => [doc.id, {
    points: [...doc.text], spans: [],
  }]))
  const accepted = []
  const rejected = []
  candidates.forEach(({ source, start, end, quote }, index) => {
    const doc = documents.get(source)
    if (!doc || !Number.isInteger(start) || !Number.isInteger(end) ||
        start < 0 || start >= end || end > doc.points.length ||
        doc.points.slice(start, end).join('') !== quote ||
        doc.spans.some(([a, b]) => start < b && end > a)) {
      rejected.push(index)
      return
    }
    doc.spans.push([start, end])
    accepted.push(index)
  })
  return { accepted, rejected }
}
