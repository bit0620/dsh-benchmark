import assert from 'node:assert/strict'
import test from 'node:test'
import { mergeConfig } from '../src/merge.js'

test('merges nested objects without dropping base keys', () => {
  assert.deepEqual(
    mergeConfig({ server: { host: 'a', port: 1 } }, { server: { port: 2 } }),
    { server: { host: 'a', port: 2 } },
  )
})

test('replaces arrays instead of concatenating or merging indexes', () => {
  assert.deepEqual(
    mergeConfig({ tags: ['a', 'b'] }, { tags: ['c'] }),
    { tags: ['c'] },
  )
})

test('ignores undefined overrides and keeps primitives replaceable', () => {
  const base = { name: 'base', count: 1, nested: { enabled: true } }
  const merged = mergeConfig(base, { name: undefined, count: 2, nested: { enabled: false } })
  assert.deepEqual(merged, { name: 'base', count: 2, nested: { enabled: false } })
  assert.deepEqual(base, { name: 'base', count: 1, nested: { enabled: true } })
})