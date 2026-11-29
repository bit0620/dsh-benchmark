import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../src/cli.js', import.meta.url))

function runCli(args, file) {
  return spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
    env: { ...process.env, TASKS_FILE: file },
  })
}

function parsed(result) {
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout.trim())
}

async function makeFile() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'feature-cli-tags-'))
  return path.join(dir, 'tasks.json')
}

test('add stores tags and list filters by tag', async () => {
  const file = await makeFile()
  const first = parsed(runCli(['add', 'write report', '--tag', 'work', '--tag', 'urgent'], file))
  assert.equal(first.text, 'write report')
  assert.deepEqual(first.tags, ['work', 'urgent'])

  parsed(runCli(['add', 'buy milk', '--tag', 'home'], file))
  const work = parsed(runCli(['list', '--tag', 'work'], file))
  assert.deepEqual(work.map(task => task.text), ['write report'])
  const all = parsed(runCli(['list'], file))
  assert.equal(all.length, 2)
})

test('done marks a task and persists it', async () => {
  const file = await makeFile()
  parsed(runCli(['add', 'ship release'], file))
  const done = parsed(runCli(['done', '1'], file))
  assert.equal(done.id, 1)
  assert.equal(done.done, true)

  const list = parsed(runCli(['list'], file))
  assert.equal(list[0].done, true)

  const missing = runCli(['done', '99'], file)
  assert.notEqual(missing.status, 0)
})