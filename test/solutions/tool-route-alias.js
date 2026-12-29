export function route(tools, request) {
  const normalize = text => text.trim().toLowerCase()
  const key = normalize(request)
  if (!key) return null
  const exact = new Set()
  const aliases = new Set()
  for (const tool of tools) {
    if (tool.enabled === false) continue
    if (normalize(tool.name) === key) exact.add(tool.id)
    if (tool.aliases?.some(alias => normalize(alias) === key)) aliases.add(tool.id)
  }
  const winners = exact.size ? exact : aliases
  if (winners.size > 1) throw new Error('ambiguous')
  return winners.values().next().value ?? null
}
