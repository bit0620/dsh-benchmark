import assert from 'node:assert/strict'
import test from 'node:test'
import { route } from '../src/index.js'

const registry = [
  { id: 'a', name: 'search', aliases: [' FIND ', 'Browse', 'browse', 'q'] },
  { id: 'b', name: 'Find', aliases: ['Q'] },
  { id: 'c', name: 'Browse', enabled: false },
]

test('canonical beats earlier alias after normalization', () => {
  assert.equal(route(registry, ' fInD '), 'b')
  assert.equal(route([{ name: '  Read ', id: 'x' }], 'read'), 'x')
  assert.equal(route([registry[0]], 'find'), 'a')
})

test('disabled canonical entries do not hide repeated aliases', () => {
  assert.equal(route(registry, 'BROWSE'), 'a')
  assert.equal(route([{ id: 'off', name: 'write', enabled: false }], 'write'), null)
})

test('reject ties at the winning tier only', () => {
  assert.throws(() => route(registry, 'q'), /ambiguous/)
  assert.throws(() => route([...registry, { name: 'Find', id: 'x' }], 'find'), /ambiguous/)
  assert.equal(route([...registry, { name: 'q', id: 'w' }], 'q'), 'w')
  assert.equal(route([registry[1], registry[1]], 'find'), 'b')
})

test('empty and unknown requests do not match', () => {
  assert.equal(route(registry, 'unknown'), null)
  assert.equal(route([{ name: ' ', id: 'blank' }], ' '), null)
})
