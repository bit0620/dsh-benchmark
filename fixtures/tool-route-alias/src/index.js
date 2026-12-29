export function route(tools, request) {
  const key = request.trim().toLowerCase()
  const match = tools.find(tool =>
    tool.enabled !== false &&
    [tool.name, ...(tool.aliases ?? [])].some(name => name.toLowerCase() === key))
  return match?.id ?? null
}
