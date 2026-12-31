#!/usr/bin/env node
/**
 * Trend report across multiple benchmark runs.
 *
 * Reads every results.json under a directory (or individual files), orders them
 * chronologically, and reports per model which cases newly regressed, failed
 * persistently across recent runs, or recovered. This surfaces degradation that
 * a single baseline-vs-candidate comparison cannot show.
 *
 * Usage:
 *   node scripts/trend.mjs [--json] [--recent <n>] <dir-or-files...>
 */
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Pure logic, exported for tests. `runs` must already be chronological.
export function analyzeTrend(runs, { recent = 2 } = {}) {
  const byModel = new Map()
  for (const run of runs) {
    for (const row of run.rows ?? []) {
      const model = row.model
      const list = byModel.get(model) ?? []
      if (!byModel.has(model)) byModel.set(model, list)
      for (const c of row.cases ?? []) {
        let entry = list.find(item => item.id === c.id)
        if (!entry) {
          entry = { id: c.id, ok: [] }
          list.push(entry)
        }
        entry.ok.push(!!c.ok)
      }
    }
  }
  const result = []
  for (const [model, cases] of byModel) {
    const modelResult = { model, cases: [], newRegressions: [], persistentFailures: [], recovered: [] }
    for (const c of cases) {
      const seq = c.ok
      const last = seq[seq.length - 1]
      const prev = seq[seq.length - 2]
      const state = {
        id: c.id,
        runs: seq.length,
        last,
        history: seq,
        newRegression: seq.length >= 2 && last === false && seq.slice(0, -1).some(value => value === true),
        persistent: seq.length >= recent && seq.slice(-recent).every(value => value === false),
        recovered: seq.length >= 2 && last === true && prev === false,
      }
      modelResult.cases.push(state)
      if (state.newRegression) modelResult.newRegressions.push(c.id)
      if (state.persistent) modelResult.persistentFailures.push(c.id)
      if (state.recovered) modelResult.recovered.push(c.id)
    }
    result.push(modelResult)
  }
  return result
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const args = process.argv.slice(2)
  let json = false
  let recent = 2
  while (args.length && args[0].startsWith('--')) {
    const flag = args.shift()
    if (flag === '--json') json = true
    else if (flag === '--recent') recent = Number(args.shift())
    else {
      console.error('unknown option: ' + flag)
      process.exit(2)
    }
  }
  if (!args.length || !Number.isInteger(recent) || recent < 1) {
    console.error('usage: node scripts/trend.mjs [--json] [--recent <n>] <dir-or-files...>')
    process.exit(2)
  }
  try {
    const files = []
    for (const target of args) {
      const resolved = path.resolve(target)
      if (!existsSync(resolved)) throw new Error('not found: ' + target)
      if ((await fs.stat(resolved)).isFile()) {
        files.push(resolved)
        continue
      }
      async function walk(dir) {
        for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name)
          if (entry.isDirectory()) {
            if (existsSync(path.join(full, 'results.json'))) files.push(path.join(full, 'results.json'))
            else await walk(full)
          } else if (entry.name === 'results.json') {
            files.push(full)
          }
        }
      }
      await walk(resolved)
    }
    const runs = []
    for (const file of files) {
      try {
        runs.push(JSON.parse(await fs.readFile(file, 'utf8')))
      } catch {
        // Skip unreadable or malformed files rather than aborting the whole trend.
      }
    }
    runs.sort((a, b) => (a.finishedAt ?? a.runId ?? '').localeCompare(b.finishedAt ?? b.runId ?? ''))
    const trend = analyzeTrend(runs, { recent })
    if (json) {
      console.log(JSON.stringify({ files, runs: runs.length, trend }, null, 2))
    } else {
      console.log(`# Trend · ${runs.length} runs`)
      console.log('')
      console.log('| Model | 题数 | 新回归 | 连续失败 (≥' + recent + ') | 恢复 |')
      console.log('| --- | --- | --- | --- | --- |')
      for (const model of trend) {
        console.log(`| ${model.model} | ${model.cases.length} | ${model.newRegressions.length} | ${model.persistentFailures.length} | ${model.recovered.length} |`)
      }
      for (const model of trend) {
        for (const [label, ids] of [['新回归', model.newRegressions], ['连续失败', model.persistentFailures], ['恢复', model.recovered]]) {
          if (ids.length) console.log(`- ${model.model} · ${label}: ${ids.join(', ')}`)
        }
      }
    }
  } catch (error) {
    console.error('trend: ' + error.message)
    process.exit(2)
  }
}
