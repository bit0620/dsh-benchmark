export function coalesce(load) {
  const pending = new Map()
  return function get(key) {
    if (!pending.has(key)) {
      const result = Promise.resolve().then(() => load(key))
      pending.set(key, result.finally(() => pending.delete(key)))
    }
    return pending.get(key)
  }
}
