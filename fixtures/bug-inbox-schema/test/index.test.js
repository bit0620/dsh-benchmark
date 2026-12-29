import test from 'node:test'
import assert from 'node:assert/strict'
import { outputs } from '../src/index.js'

// Minimal independent contract verifier for the supported schema subset.
function check(schema, value) {
  if (schema.type === 'array') return Array.isArray(value) && value.every(row => check(schema.items, row))
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    if (schema.additionalProperties !== false) return false
    if (!schema.required.every(key => Object.hasOwn(value, key))) return false
    return Object.keys(value).every(k =>
      Object.hasOwn(schema.properties, k) && check(schema.properties[k], value[k]))
  }
  if (schema.type === 'integer') return Number.isInteger(value)
  return typeof value === schema.type
}

function validate(name, value, expected) {
  assert.equal(check(outputs[name], value), expected, name + ' ' + JSON.stringify(value))
}

test('the three registered outputs are closed objects', () => {
  assert.deepEqual(Object.keys(outputs).sort(), ['reading_feeds', 'reading_import', 'reading_stats'])
  for (const schema of Object.values(outputs)) {
    assert.equal(schema.type, 'object')
    assert.equal(schema.additionalProperties, false)
    assert.deepEqual([...schema.required].sort(), Object.keys(schema.properties).sort())
    assert.equal(schema.properties.ok.type, 'boolean')
  }
})

test('the import handler returns both counters, including zero', () => {
  const result = { ok: true, path: 'imports/view.json', imported: 4, skipped: 0, feedsImported: 0, rulesImported: 1 }
  validate('reading_import', result, true)
  for (const key of Object.keys(result)) {
    const copy = { ...result }
    delete copy[key]
    validate('reading_import', copy, false)
  }
  validate('reading_import', { ...result, path: 1 }, false)
  for (const field of ['imported', 'skipped', 'feedsImported', 'rulesImported']) {
    for (const value of [null, true, '0', 1.5]) {
      validate('reading_import', { ...result, [field]: value }, false)
    }
  }
  validate('reading_import', { ...result, other: 2 }, false)
})

test('each stats series accepts dated integer counts or no events', () => {
  const event = { date: '2026-01-12', count: 1 }
  const result = { ok: true, all: 1, activity: [], readActivity: [] }
  validate('reading_stats', result, true)
  validate('reading_stats', { ...result, all: '1' }, false)
  validate('reading_stats', { ...result, all: 1.5 }, false)
  for (const key of ['activity', 'readActivity']) {
    validate('reading_stats', { ...result, [key]: [event] }, true)
    for (const invalid of [null, [1], [{ date: 7, count: 0 }], [{ date: 'x' }],
      [{ count: 2 }], [{ ...event, count: 1.3 }], [{ ...event, note: 'x' }]]) {
      validate('reading_stats', { ...result, [key]: invalid }, false)
    }
  }
})

test('feed items allow both legacy and current rows, even when only one extra field is present', () => {
  const old = { id: 's1', title: 'Inbox', count: 2 }
  const feed = { ...old, unread: 0, addedAt: '2026-01-11' }
  const result = feeds => ({ ok: true, feeds })
  validate('reading_feeds', result([]), true)
  validate('reading_feeds', result([old, feed, { ...old, unread: 1 }, { ...old, addedAt: 'yesterday' }]), true)
  for (const invalid of [{ ...feed, unread: '1' }, { ...feed, unread: 1.5 }, { ...feed, addedAt: 5 }, { ...feed, count: 1.1 },
    { ...feed, extra: true }, { ...feed, id: 3 }, { ...feed, title: null }]) {
    validate('reading_feeds', result([old, invalid]), false)
  }
  for (const key of Object.keys(old)) {
    const copy = { ...feed }
    delete copy[key]
    validate('reading_feeds', result([copy]), false)
  }
})
