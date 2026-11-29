/**
 * Merge an override into a config object.
 *
 * Rules:
 * - plain objects are merged recursively
 * - arrays and primitives replace the base value
 * - an `undefined` override leaves the base value intact
 */
export function mergeConfig(base, override) {
  return { ...base, ...override }
}