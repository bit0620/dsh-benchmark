import assert from 'node:assert/strict'
import test from 'node:test'
import { ready } from '../src/index.js'

const job = (id, priority, options = {}) => ({ id, priority, state: 'waiting', ...options })

test('active and newly claimed locks block others but not the entire queue', () => {
  const jobs = [
    job('running', 0, { state: 'running', lock: 'x' }),
    job('blocked', 20, { lock: 'x' }), job('copy', 2, { lock: 'y' }),
    job('index', 7, { lock: 'y' }), job('audit', 1), job('other', 0),
  ]
  const original = structuredClone(jobs)
  assert.deepEqual(ready(jobs, 3), ['index', 'audit'])
  assert.deepEqual(jobs, original)
})

test('dependencies need an earlier completion, not merely a dispatch', () => {
  const jobs = [
    job('failed', 0, { state: 'failed' }), job('done', 1, { state: 'done', lock: 'x' }),
    job('missing', 3, { needs: ['absent'] }), job('parent', 4, { needs: ['done'], lock: 'x' }),
    job('child', 2, { needs: ['parent'] }), job('blocked', 9, { needs: ['done', 'failed'] }),
  ]
  assert.deepEqual(ready(jobs, 6), ['parent'])
})

test('stable tie breaks, zero capacity and excess running jobs', () => {
  const jobs = [job('z', 1), job('a', 1), job('b', 2)]
  assert.deepEqual(ready(jobs, 3), ['b', 'z', 'a'])
  assert.deepEqual(ready(jobs, 0), [])
  assert.deepEqual(ready([...jobs, job('busy', 1, { state: 'running' })], 1), [])
})

test('a join is eligible when all its prerequisites are done, regardless of input order', () => {
  const jobs = [
    job('merge', 3, { needs: ['left', 'right'] }),
    job('right', 0, { state: 'done' }),
    job('left', 0, { state: 'done' }),
    job('audit', 1),
  ]
  assert.deepEqual(ready(jobs, 1), ['merge'])
  assert.deepEqual(ready([...jobs, job('wait', 5, { needs: ['left', 'unknown'] })], 2), ['merge', 'audit'])
})
