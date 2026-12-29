#!/usr/bin/env node
import { readFile, writeFile, rename, unlink } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { renderDashboard } from '../src/dashboard.mjs'

async function readSummary(file) {
  const text = await readFile(file, 'utf8')
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('invalid summary JSON')
  }
}

async function main([file, review, ...extra]) {
  if (!file || extra.length || [file, review].some(f => f !== undefined && !/\.json$/i.test(f))) {
    throw new Error('usage: node scripts/dashboard.mjs <results.json> [holdout.json]')
  }
  const html = renderDashboard(await readSummary(file), review ? await readSummary(review) : undefined)
  const target = path.join(path.dirname(path.resolve(file)), 'dashboard.html')
  // Replace an existing report atomically without following an output symlink.
  const temp = target + '.' + randomUUID()
  await writeFile(temp, html, { flag: 'wx', mode: 0o600 })
  try {
    await rename(temp, target)
  } catch (error) {
    await unlink(temp)
    throw error
  }
  console.log('Saved ' + target)
}

main(process.argv.slice(2)).catch(error => {
  console.error('dashboard: ' + error.message)
  process.exitCode = 1
})
