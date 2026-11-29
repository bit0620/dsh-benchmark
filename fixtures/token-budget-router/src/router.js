/**
 * Choose the cheapest available model that fits the request.
 *
 * @param {Array<{name: string, inputPerMTok: number, outputPerMTok: number, maxContext: number, available?: boolean}>} models
 * @param {{inputTokens: number, outputTokens: number}} request
 * @returns {{name: string, costUsd: number}}
 */
export function route(models, request) {
  return { name: models[0]?.name, costUsd: 0 }
}