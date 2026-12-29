export function nextDelay(request) {
  if (request.status < 500 && request.status !== 429) return null
  if (request.attempt > 4) return null
  return request.retryAfterMs || 100 * request.attempt
}
