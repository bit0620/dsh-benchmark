export function citations(sources, candidates) {
  const accepted = []
  const rejected = []
  candidates.forEach((item, i) => {
    const doc = sources.find(row => row.id === item.source)
    if (doc && doc.text.slice(item.start, item.end) === item.quote) accepted.push(i)
    else rejected.push(i)
  })
  return { accepted, rejected }
}
