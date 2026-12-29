export function parseAnnotations(text) {
  const input = text.replace(/^\uFEFF/, '')
  const rows = []
  let row = []
  let value = ''
  let state = 'start'
  function pushCell() {
    row.push(value)
    value = ''
    state = 'start'
  }
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (state === 'quoted') {
      if (ch !== '"') value += ch
      else if (input[i + 1] === '"') {
        value += '"'
        i++
      } else state = 'closed'
    } else if (ch === ',') {
      pushCell()
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[++i] !== '\n') throw new SyntaxError()
      pushCell()
      rows.push(row)
      row = []
    } else if (state === 'closed') {
      throw new SyntaxError()
    } else if (ch === '"') {
      if (state !== 'start') throw new SyntaxError()
      state = 'quoted'
    } else {
      value += ch
      state = 'plain'
    }
  }
  if (state === 'quoted') throw new SyntaxError()
  if (state !== 'start' || row.length) {
    pushCell()
    rows.push(row)
  }
  return rows
}
