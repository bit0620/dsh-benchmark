#!/usr/bin/env node
/**
 * Compare two benchmark results.json files case by case.
 *
 * Usage: node scripts/compare-runs.mjs <baseline.json> <candidate.json>
 *
 * Refuses to compare different suite hashes or task counts.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { summarizeRow } from '../src/analysis.mjs'

const [baselinePath, candidatePath] = process.argv.slice(2)
if (!baselinePath || !candidatePath) {
  console.error('usage: node scripts/compare-runs.mjs <baseline.json> <candidate.json>')
  process.exit(2)
}

const baseline = JSON.parse(await fs.readFile(path.resolve(baselinePath), 'utf8'))
const candidate = JSON.parse(await fs.readFile(path.resolve(candidatePath), 'utf8'))

if (!baseline.suiteSha256 || baseline.suiteSha256 !== candidate.suiteSha256) {
  throw new Error(`suite hashes differ: ${baseline.suiteSha256} vs ${candidate.suiteSha256}`)
}
if (baseline.inputsSha256 !== candidate.inputsSha256) throw new Error('fixture hashes differ or are unavailable on one side')
if ((baseline.repeat ?? 1) !== (candidate.repeat ?? 1)) throw new Error('repeat settings differ')
for (const report of [baseline, candidate]) {
  if (report.environment?.suiteChangedDuringRun || report.environment?.dshRegressChanged) throw new Error('input drift during run')
}
for (const key of ['dsh', 'dshRegress']) {
  if (baseline.environment?.[key] !== candidate.environment?.[key]) throw new Error(key + ' versions differ')
}

const byModel = model => {
  const rows = Array.isArray(model) ? model : [model]
  return new Map(rows.map(row => [row.model, row]))
}

const baseRows = byModel(baseline.rows)
const nextRows = byModel(candidate.rows)
if (baseRows.size !== baseline.rows.length || nextRows.size !== candidate.rows.length) throw new Error('duplicate model name')
const target = (report, name) => {
  const entry = report.environment?.configuredTargets?.find(t => t.name === name)
  return entry ? JSON.stringify([entry.provider, entry.model]) : null
}

for (const [name, next] of nextRows) {
  const base = baseRows.get(name)
  console.log(`\n${name}`)
  if (!base) {
    console.log('  new model; no baseline row')
    continue
  }
  if (base.error || next.error) throw new Error('cannot compare failed runner for ' + name)
  if (target(baseline, name) !== target(candidate, name)) throw new Error('configured targets differ for ' + name)
  if ((base.dshRegress ?? baseline.environment?.dshRegress) !== (next.dshRegress ?? candidate.environment?.dshRegress)) {
    throw new Error('runner versions differ for ' + name)
  }
  if (!summarizeRow(base, baseline.repeat).complete || !summarizeRow(next, candidate.repeat).complete) {
    throw new Error('incomplete or invalid samples for ' + name)
  }
  const ids = row => (row.cases ?? []).map(item => item.id).sort()
  if (!Array.isArray(base.cases) || !Array.isArray(next.cases) ||
    base.total !== next.total || base.cases.length !== base.total || next.cases.length !== next.total ||
    JSON.stringify(ids(base)) !== JSON.stringify(ids(next))) throw new Error('case selections differ for ' + name)
  if (base.profile !== next.profile) throw new Error('profiles differ for ' + name)
  console.log(
    `  gate ${base.ok ? 'pass' : 'fail'} -> ${next.ok ? 'pass' : 'fail'} · ` +
    `cases ${base.passed}/${base.total} -> ${next.passed}/${next.total} · ` +
    `tokens ${base.tokens} -> ${next.tokens} · time ${formatDuration(base.durationMs)} -> ${formatDuration(next.durationMs)}`,
  )

  const flakySet = row => new Set(
    Array.isArray(row.flakyCases) && row.flakyCases.length > 0
      ? row.flakyCases
      : (row.cases ?? []).filter(item => item.flaky).map(item => item.id),
  )
  const baseFlaky = flakySet(base)
  const nextFlaky = flakySet(next)
  for (const id of nextFlaky) if (!baseFlaky.has(id)) console.log(`  ! ${id}: new flaky case`)
  for (const id of baseFlaky) if (!nextFlaky.has(id)) console.log(`  ! ${id}: no longer flaky`)

  const baseCases = new Map(base.cases.map(item => [item.id, item]))
  const nextCases = new Map(next.cases.map(item => [item.id, item]))
  for (const [id, nextCase] of nextCases) {
    const baseCase = baseCases.get(id)
    if (!baseCase) {
      console.log(`  + ${id}: new case`)
      continue
    }
    if (baseCase.ok !== nextCase.ok) {
      console.log(`  ! ${id}: ${baseCase.ok ? 'pass' : 'fail'} -> ${nextCase.ok ? 'pass' : 'fail'}`)
    }
    if (baseCase.timeouts !== nextCase.timeouts) {
      console.log(`  ! ${id}: timeouts ${baseCase.timeouts} -> ${nextCase.timeouts}`)
    }
  }
  for (const id of baseCases.keys()) {
    if (!nextCases.has(id)) console.log(`  - ${id}: missing from candidate`)
  }
}

for (const name of baseRows.keys()) {
  if (!nextRows.has(name)) console.log(`\n${name}: missing from candidate`)
}

function formatDuration(ms) {
  if (!Number.isFinite(ms)) return '—'
  if (ms < 60_000) return `${(ms / 1000).toFixed(0)}s`
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`
}
