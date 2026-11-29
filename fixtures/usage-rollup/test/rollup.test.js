import test from 'node:test'
import assert from 'node:assert/strict'

import { parseUsageJsonl, rollup } from '../src/rollup.js'

test('parseUsageJsonl ignores blank lines and counts malformed ones', () => {
  const text = [
    '{"id":"e1","session":"s1","model":"m1","inputTokens":10,"outputTokens":5}',
    '',
    '   ',
    'not json',
    '{"id":"e2","session":"s1","model":"m1","inputTokens":1,"outputTokens":2,"cacheTokens":3}',
    '{"id":"e3","session":"s1","model":"m1","inputTokens":1}',
  ].join('\n')

  const parsed = parseUsageJsonl(text)
  assert.equal(parsed.events.length, 2)
  assert.equal(parsed.skipped, 2)
  assert.deepEqual(parsed.events[0], {
    id: 'e1', session: 's1', model: 'm1', inputTokens: 10, outputTokens: 5,
  })
  assert.deepEqual(parsed.events[1], {
    id: 'e2', session: 's1', model: 'm1', inputTokens: 1, outputTokens: 2, cacheTokens: 3,
  })
})

test('parseUsageJsonl rejects invalid fields', () => {
  const invalid = [
    { id: '', session: 's1', model: 'm1', inputTokens: 1, outputTokens: 1 },
    { id: 'a', session: 's1', model: 'm1', inputTokens: -1, outputTokens: 1 },
    { id: 'b', session: 's1', model: 'm1', inputTokens: 1, outputTokens: 1, cacheTokens: -2 },
    { id: 'c', session: 's1', model: 'm1', inputTokens: '1', outputTokens: 1 },
    { id: 'd', session: 's1', model: 'm1', inputTokens: 1, outputTokens: 1, cacheTokens: '2' },
  ]
  const text = invalid.map(value => JSON.stringify(value)).join('\n')
  const parsed = parseUsageJsonl(text)
  assert.equal(parsed.events.length, 0)
  assert.equal(parsed.skipped, invalid.length)
})

test('rollup aggregates by session and model with stable ordering', () => {
  const events = [
    { id: 'a', session: 's2', model: 'm2', inputTokens: 5, outputTokens: 7 },
    { id: 'b', session: 's1', model: 'm2', inputTokens: 1, outputTokens: 1 },
    { id: 'c', session: 's1', model: 'm1', inputTokens: 10, outputTokens: 20, cacheTokens: 3 },
    { id: 'd', session: 's1', model: 'm2', inputTokens: 2, outputTokens: 2 },
  ]

  const report = rollup(events)
  assert.equal(report.duplicates, 0)
  assert.deepEqual(report.sessions.map(session => session.session), ['s1', 's2'])
  assert.deepEqual(report.sessions[0].models, [
    { model: 'm1', inputTokens: 10, outputTokens: 20, cacheTokens: 3, totalTokens: 33, events: 1 },
    { model: 'm2', inputTokens: 3, outputTokens: 3, cacheTokens: 0, totalTokens: 6, events: 2 },
  ])
  assert.deepEqual(report.sessions[1].models, [
    { model: 'm2', inputTokens: 5, outputTokens: 7, cacheTokens: 0, totalTokens: 12, events: 1 },
  ])
})

test('rollup counts an event id once and keeps the first occurrence', () => {
  const events = [
    { id: 'dup', session: 's1', model: 'm1', inputTokens: 10, outputTokens: 1 },
    { id: 'unique', session: 's1', model: 'm1', inputTokens: 2, outputTokens: 3 },
    { id: 'dup', session: 's2', model: 'm9', inputTokens: 999, outputTokens: 999 },
  ]

  const report = rollup(events)
  assert.equal(report.duplicates, 1)
  assert.deepEqual(report.sessions.map(session => session.session), ['s1'])
  assert.deepEqual(report.sessions[0].models, [
    { model: 'm1', inputTokens: 12, outputTokens: 4, cacheTokens: 0, totalTokens: 16, events: 2 },
  ])
})

test('rollup is order independent and does not mutate its input', () => {
  const events = [
    { id: 'a', session: 's1', model: 'm1', inputTokens: 1, outputTokens: 2 },
    { id: 'b', session: 's2', model: 'm2', inputTokens: 3, outputTokens: 4, cacheTokens: 5 },
    { id: 'c', session: 's1', model: 'm2', inputTokens: 6, outputTokens: 7 },
  ]
  const snapshot = JSON.stringify(events)

  assert.deepEqual(rollup(events), rollup([...events].reverse()))
  assert.equal(JSON.stringify(events), snapshot)
})

test('rollup returns an empty report when there are no events', () => {
  assert.deepEqual(rollup([]), { sessions: [], duplicates: 0 })
})