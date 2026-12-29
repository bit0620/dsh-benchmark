export function nextDelay({ status, operation, key, attempt, retryAfterMs, remainingMs }) {
  if (attempt >= 4 || ![429, 502, 503, 504].includes(status)) return null
  if (operation === 'write') {
    if (typeof key !== 'string' || !key.trim()) return null
  } else if (operation !== 'read') return null
  const serverDelay = Number.isFinite(retryAfterMs) && retryAfterMs >= 0
    ? Math.ceil(retryAfterMs) : 0
  const delay = Math.max(100 * 2 ** (attempt - 1), serverDelay)
  return delay + 50 <= remainingMs ? delay : null
}
