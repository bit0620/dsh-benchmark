import test from 'node:test'
import assert from 'node:assert/strict'
import { choose, chooseWithEvaluator } from '../src/index.js'

const score = (name, value) => ({ name, value })
const row = (id, scores) => ({ id, scores })
const quality = value => score('quality', value)
const debug = value => score('debug', value)

test('a high diagnostic cannot promote a weak completion', () => {
  const candidates = [
    row('x', [debug(1), quality(0.1)]),
    row('y', [quality(0.6), debug(0.4)]),
  ]
  assert.deepEqual(choose(candidates, 'quality'), { id: 'y', score: 0.6 })
  assert.deepEqual(choose(candidates, 'debug'), { id: 'x', score: 1 })
})

test('the name match is exact, first matching score wins, scalar results remain valid', () => {
  const list = Object.freeze([score('Quality', 77), quality(-7), quality(12)])
  const candidates = Object.freeze([Object.freeze(row('a', list)), row('b', -2)])
  assert.deepEqual(choose(candidates, 'quality'), { id: 'b', score: -2 })
  assert.deepEqual(choose(candidates, 'Quality'), { id: 'a', score: 77 })
  assert.deepEqual(choose([row('o', 0)], 'quality'), { id: 'o', score: 0 })
})

test('empty inputs do not fabricate a winner or touch the evaluator', async () => {
  assert.equal(choose([], 'quality'), null)
  assert.equal(await chooseWithEvaluator([], 'quality', assert.fail), null)
})

test('missing objective ranks zero, even with diagnostics or a negative competitor', async () => {
  for (const listed of [[], [debug(0.91)]]) {
    for (const value of [-0.1, 0, 0.2]) {
      const a = row('a', listed)
      const b = row('b', [quality(value)])
      for (const pair of [[a, b], [b, a]]) {
        const expected = { id: value < 0 ? 'a' : value > 0 ? 'b' : pair[0].id, score: Math.max(value, 0) }
        assert.deepEqual(choose(pair, 'quality'), expected)
        const calls = []
        const observed = await chooseWithEvaluator(pair, 'quality', async id => {
          calls.push(id)
          return id === 'a' ? listed : b.scores
        })
        assert.deepEqual(calls, pair.map(item => item.id))
        assert.deepEqual(observed, expected)
      }
    }
  }
})

test('a null ID uses cached scores; the other IDs are evaluated once in input order', async () => {
  const rows = Object.freeze([row('a', 9), row(null, [quality(0.8)]), row('b', 10)])
  const saved = structuredClone(rows)
  const called = []
  const result = await chooseWithEvaluator(rows, 'quality', async id => {
    called.push(id)
    return id === 'a' ? [quality(0.5), debug(0.99)] : 0.8
  })
  assert.deepEqual(result, { id: null, score: 0.8 })
  assert.deepEqual(called, ['a', 'b'])
  assert.deepEqual(rows, saved)
})

test('evaluation errors propagate without rerunning the batch', async () => {
  const calls = []
  await assert.rejects(chooseWithEvaluator([row('a', 2), row('b', 3)], 'quality', async id => {
    calls.push(id)
    throw new Error('offline')
  }), /offline/)
  assert.deepEqual(calls, ['a'])
})
