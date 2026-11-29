/**
 * Retry an async operation up to `attempts` times.
 *
 * The operation receives the 1-based attempt number. `sleep` is injectable so
 * tests do not need to wait in real time. The final failure must be rethrown.
 */
export async function retry(operation, options = {}) {
  return operation(1)
}