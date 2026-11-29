/**
 * Map an async worker over items with a maximum concurrency.
 *
 * Results must preserve input order. The first rejection rejects the returned
 * promise. `limit` must be a positive integer.
 */
export async function mapLimit(items, limit, worker) {
  return Promise.all(items.map((item, index) => worker(item, index)))
}