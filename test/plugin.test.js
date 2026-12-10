import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { apply } from '../index.js'

function register() {
  let definition
  apply({
    tools: {
      register(value) {
        definition = value
      },
    },
  })
  return definition
}

test('registers benchmark_run with the documented parameters', () => {
  const definition = register()
  assert.equal(definition.name, 'benchmark_run')
  assert.deepEqual(Object.keys(definition.parameters.properties).sort(), [
    'caseIds',
    'cwd',
    'dryRun',
    'models',
    'outDir',
    'repeat',
    'suite',
    'timeout',
  ])
  assert.deepEqual(definition.parameters.required ?? [], [])
  assert.equal(definition.isConcurrencySafe(), false)
})

test('dry run validates the suite and reports the model matrix', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-benchmark-plugin-'))
  const definition = register()
  const value = await definition.execute(
    { cwd: root, dryRun: true },
    { signal: new AbortController().signal },
  )

  assert.equal(value.dryRun, true)
  assert.equal(value.runId, '')
  assert.equal(value.models.length, 2)
  assert.match(value.suiteSha256, /^[0-9a-f]{64}$/)

  const rendered = definition.output.render({}, value)
  assert.match(rendered[0].text, /dry run · 2 model\(s\)/)
})

test('rejects invalid repeat and caseIds', async () => {
  const definition = register()
  const exec = { signal: new AbortController().signal }
  await assert.rejects(() => definition.execute({ repeat: 0 }, exec), /`repeat` must be a positive integer/)
  await assert.rejects(() => definition.execute({ caseIds: [] }, exec), /`caseIds` must be a non-empty array of strings/)
  await assert.rejects(() => definition.execute({ timeout: 0 }, exec), /`timeout` must be a positive integer/)
})
