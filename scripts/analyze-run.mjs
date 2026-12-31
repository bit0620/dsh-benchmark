#!/usr/bin/env node
// Recompute a saved summary from matching native dsh-regress results, never running a task.
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { caseRows, enrich } from '../src/analysis.mjs'
import { renderLeaderboard } from '../src/runner.mjs'

async function main([file, rawPath, ...rest]) {
  if (!file || rest.length) throw new Error('usage: npm run analyze -- <results.json> [raw run directory]')
  const dir = path.dirname(path.resolve(file))
  const report = JSON.parse(await readFile(file, 'utf8'))
  if (report.benchmark !== 'dsh-benchmark' || !/^\d{14,17}$/.test(report.runId) || !Array.isArray(report.rows)) {
    throw new Error('expected a dsh-benchmark run summary')
  }
  const nested = path.join(dir, 'runs', report.runId)
  const root = rawPath ? path.resolve(rawPath) : existsSync(nested) ? nested : path.join(dir, '..', 'runs', report.runId)
  const byId = new Map()
  const expected = new Set(report.rows.filter(row => !row.error).map(row => row.runId))
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const target = path.join(root, entry.name, 'results.json')
    if (!existsSync(target)) continue
    const detail = JSON.parse(await readFile(target, 'utf8'))
    if (!expected.has(detail.runId)) continue
    if (!detail.runId || byId.has(detail.runId)) throw new Error('invalid or duplicate raw run id')
    byId.set(detail.runId, detail)
  }
  for (const row of report.rows) {
    if (row.error) {
      row.error = ['runner-error', 'runner-timeout', 'cancelled', 'invalid-results'].includes(row.error) ? row.error : 'runner-error'
      continue
    }
    const detail = byId.get(row.runId)
    if (!detail) throw new Error('no matching raw results for ' + row.model)
    const cases = caseRows(detail)
    const prior = new Map((row.cases ?? []).map(c => [c.id, c]))
    if (cases.length !== row.total || cases.filter(c => c.ok).length !== row.passed ||
        detail.gate?.ok !== row.ok || detail.summary?.usage?.totalTokens !== row.tokens ||
        (prior.size && cases.some(c => prior.get(c.id)?.ok !== c.ok))) {
      throw new Error('raw case results disagree with the saved summary for ' + row.model)
    }
    // Older engines may omit tags, so retain the original labels by task ID.
    for (const [i, item] of cases.entries()) {
      const raw = detail.cases[i].tags
      const saved = prior.get(item.id)?.tags
      if (raw === undefined && saved === undefined) continue
      const tags = raw ?? saved
      if (!Array.isArray(tags) || !tags.every(t => typeof t === 'string')) throw new Error('invalid tags for ' + item.id)
      item.tags = tags.length ? tags : ['default']
      if (saved !== undefined && !isDeepStrictEqual(saved, item.tags)) {
        throw new Error('raw case tags disagree with the saved summary for ' + item.id)
      }
    }
    row.cases = cases
    row.flakyCases = cases.filter(c => c.flaky).map(c => c.id)
  }
  enrich(report)
  const name = path.join(dir, 'analysis')
  await writeFile(name + '.json', JSON.stringify(report, null, 2) + '\n')
  await writeFile(name + '.md', renderLeaderboard(report))
  console.log('Saved ' + name + '.json and ' + name + '.md')
}
main(process.argv.slice(2)).catch(error => {
  console.error('analyze: ' + error.message)
  process.exitCode = 1
})
