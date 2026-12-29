export function coalesce(load) {
  const cache = new Map()
  return async function get(key) {
    if (cache.has(key)) return cache.get(key)
    const result = await load(key)
    cache.set(key, result)
    return result
  }
}
