import assert from 'node:assert/strict'
import test from 'node:test'
import { resume } from '../src/index.js'

const steps = [{ id: 'find', kind: 'read' }, { id: 'save', kind: 'write' }]
const event = (id, seq, event) => ({ id, seq, event })
const found = event('find', 2, 'committed')

test('an uncertain write is not issued twice automatically', () => {
  const journal = [event('save', 5, 'started'), event('save', 3, 'failed'), found]
  const copy = structuredClone(journal)
  assert.deepEqual(resume(steps, journal), { action: 'review', id: 'save' })
  assert.deepEqual(journal, copy)
})

test('a later rollback supersedes an earlier commit', () => {
  const journal = [found, event('save', 8, 'rolledBack'), event('save', 7, 'committed')]
  assert.deepEqual(resume(steps, journal), { action: 'run', id: 'save' })
})

test('unfinished reads and confirmed failures can retry', () => {
  assert.deepEqual(resume(steps, [event('find', 10, 'started')]), { action: 'retry', id: 'find' })
  assert.deepEqual(resume(steps, [found, event('save', 3, 'failed')]), { action: 'retry', id: 'save' })
})

test('respect plan order, ignore unrelated and stale records', () => {
  assert.deepEqual(resume(steps, [event('extra', 99, 'committed')]), { action: 'run', id: 'find' })
  assert.deepEqual(resume(steps, [found, event('find', 1, 'started'), event('save', 3, 'committed')]),
    { action: 'done', id: null })
  assert.deepEqual(resume([], []), { action: 'done', id: null })
})
