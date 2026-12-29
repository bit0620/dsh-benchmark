import assert from 'node:assert/strict'
import test from 'node:test'
import { collect } from '../src/index.js'

test('empty pages and empty-string cursors are valid; first item wins', async () => {
  const inputs = []
  const pages = new Map([
    [null, { items: [{ id: 'a', n: 1 }], next: '' }],
    ['', { items: [], next: '0' }],
    ['0', { items: [{ id: 'b' }, { id: 'a', n: 2 }, { id: 'b' }], next: null }],
  ])
  const report = await collect(async key => {
    inputs.push(key)
    return pages.get(key)
  }, 3)
  assert.deepEqual(inputs, [null, '', '0'])
  assert.deepEqual(report, { items: [{ id: 'a', n: 1 }, { id: 'b' }], pages: 3, stop: 'end' })
})

test('cycle beats limit and never triggers another fetch', async () => {
  for (const limit of [3, 10]) {
    const visited = []
    const result = await collect(async key => {
      visited.push(key)
      return { items: [], next: key === 'a' ? 'b' : 'a' }
    }, limit)
    assert.deepEqual(result, { items: [], pages: 3, stop: 'cycle' })
    assert.deepEqual(visited, [null, 'a', 'b'])
  }
})

test('limit before initial request or before the next page', async () => {
  let count = 0
  const fetch = async () => ({ items: [], next: String(++count) })
  assert.deepEqual(await collect(fetch, 0), { items: [], pages: 0, stop: 'limit' })
  assert.deepEqual(await collect(fetch, 1), { items: [], pages: 1, stop: 'limit' })
  assert.equal(count, 1)
})

test('preserve provider errors', async () => {
  const err = new Error('offline')
  await assert.rejects(collect(async () => { throw err }, 1), cause => cause === err)
})
