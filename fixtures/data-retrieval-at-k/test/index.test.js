import assert from 'node:assert/strict'
import test from 'node:test'
import { retrieval } from '../src/index.js'

const query = (relevant, ranked) => ({ relevant, ranked })

test('duplicates use slots without collecting extra recall', () => {
  const queries = [
    query(['a', 'b', 'a'], ['x', 'a', 'a', 'b']), query(['c'], ['c']), query([], ['x']), query(['d'], [])
  ]
  const original = structuredClone(queries)
  assert.deepEqual(retrieval(queries, 3), { evaluated: 3, skipped: 1, hitRate: 2 / 3, mrr: 0.5, recall: 0.5 })
  assert.deepEqual(queries, original)
})

test('a hit just beyond k has no effect, and rank is one-based', () => {
  const queries = [query(['z'], ['x', 'x', 'z'])]
  assert.deepEqual(retrieval(queries, 2), { evaluated: 1, skipped: 0, hitRate: 0, mrr: 0, recall: 0 })
  assert.deepEqual(retrieval(queries, 3), { evaluated: 1, skipped: 0, hitRate: 1, mrr: 1 / 3, recall: 1 })
})

test('no evaluable queries', () => {
  for (const queries of [[], [query([], [])]]) {
    assert.deepEqual(retrieval(queries, 1), { evaluated: 0, skipped: queries.length, hitRate: 0, mrr: 0, recall: 0 })
  }
})

test('a rank-one answer satisfies a single-document query', () => {
  assert.deepEqual(retrieval([query(['x'], ['x'])], 1), {
    evaluated: 1, skipped: 0, hitRate: 1, mrr: 1, recall: 1
  })
})
