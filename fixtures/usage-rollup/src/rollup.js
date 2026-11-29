/**
 * Parse a JSONL usage log.
 *
 * Each non-blank line must be a JSON object with:
 * - non-empty string `id`, `session` and `model`;
 * - finite, non-negative `inputTokens` and `outputTokens`;
 * - absent `cacheTokens`, or a finite, non-negative number.
 *
 * Lines that are blank are ignored. Lines that fail the rules above are
 * counted in `skipped` and left out of `events`.
 *
 * @param {string} text
 * @returns {{events: Array<{id: string, session: string, model: string, inputTokens: number, outputTokens: number, cacheTokens?: number}>, skipped: number}}
 */
export function parseUsageJsonl(text) {
  return { events: [], skipped: 0 }
}

/**
 * Aggregate usage events into a stable per-session report.
 *
 * Events are deduplicated by `id` (first occurrence wins). Each session is one
 * entry; sessions and models are sorted lexicographically. A model entry sums
 * input/output/cache tokens (absent `cacheTokens` counts as 0), reports the
 * total, and counts the events that contributed to it. The returned report's
 * `duplicates` field is the number of events whose id had already been seen.
 *
 * @param {Array<{id: string, session: string, model: string, inputTokens: number, outputTokens: number, cacheTokens?: number}>} events
 * @returns {{sessions: Array<{session: string, models: Array<{model: string, inputTokens: number, outputTokens: number, cacheTokens: number, totalTokens: number, events: number}>}>, duplicates: number}}
 */
export function rollup(events) {
  return { sessions: [], duplicates: 0 }
}