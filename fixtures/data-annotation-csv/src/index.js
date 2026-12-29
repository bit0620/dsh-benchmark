export function parseAnnotations(text) {
  if (!text) return []
  return text.trimEnd().split(/\r?\n/).map(line =>
    line.split(',').map(cell => cell.trim().replace(/^"|"$/g, '')))
}
