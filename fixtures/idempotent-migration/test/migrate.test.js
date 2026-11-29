import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { migrate } from '../src/migrate.js'

const inputPath = fileURLToPath(new URL('../data/records.json', import.meta.url))

test('running the migration twice does not duplicate records', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'migration-'))
  const outputPath = path.join(dir, 'out.json')
  try {
    const first = await migrate(inputPath, outputPath)
    const second = await migrate(inputPath, outputPath)
    const stored = JSON.parse(await fs.readFile(outputPath, 'utf8'))

    assert.deepEqual(second, first)
    assert.equal(stored.length, 2)
    assert.deepEqual(stored.map(record => record.id), ['a1', 'b2'])
    assert.ok(stored.every(record => record.slug === record.name.toLowerCase().replaceAll(' ', '-')))
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('preserves output-only records after the input records', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'migration-'))
  const outputPath = path.join(dir, 'out.json')
  try {
    await fs.writeFile(outputPath, JSON.stringify([{ id: 'old', name: 'Old Record', slug: 'old-record' }]), 'utf8')
    const result = await migrate(inputPath, outputPath)
    assert.deepEqual(result.map(record => record.id), ['a1', 'b2', 'old'])
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})