#!/usr/bin/env node
/**
 * Compare two benchmark results.json files case by case.
 *
 * Usage: node scripts/compare-runs.mjs [--gate] <baseline.json> <candidate.json>
 *
 * Refuses to compare different suite hashes or task counts.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { budgetViolations, segmentDropViolations, summarizeRow } from '../src/analysis.mjs'

const args = process.argv.slice(2)
let gate = false
let maxTokenIncrease = null
let maxLatencyIncrease = null
let maxSegmentDrop = null
while (args.length && args[0].startsWith('--')) {
  const flag = args.shift()
  if (flag === '--gate') gate = true
  else if (flag === '--max-token-increase') maxTokenIncrease = Number(args.shift())
  else if (flag === '--max-latency-increase') maxLatencyIncrease = Number(args.shift())
  else if (flag === '--max-segment-drop') maxSegmentDrop = Number(args.shift())
  else {
    console.error('unknown option: ' + flag)
    process.exit(2)
  }
}
for (const [flag, value] of [['--max-token-increase', maxTokenIncrease], ['--max-latency-increase', maxLatencyIncrease], ['--max-segment-drop', maxSegmentDrop]]) {
  if (value != null && (!Number.isFinite(value) || value < 0)) {
    console.error(flag + ' must be a non-negative number')
    process.exit(2)
  }
}
const [baselinePath, candidatePath] = args
if (!baselinePath || !candidatePath || args.length !== 2) {
  console.error('usage: node scripts/compare-runs.mjs [--gate] [--max-token-increase <frac>] [--max-latency-increase <frac>] [--max-segment-drop <frac>] <baseline.json> <candidate.json>')
  process.exit(2)
}

// An invalid comparison must never look like a model regression in CI.
const regressions = []
try {
  await compare()
  if (gate) {
    console.log('Regressions: ' + regressions.length)
    if (regressions.length) process.exitCode = 1
  }
} catch (error) {
  console.error('compare: ' + error.message)
  process.exitCode = 2
}

async function compare() {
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
  if (baseline.environment?.dshRegress !== candidate.environment?.dshRegress) throw new Error('dshRegress versions differ')
  // Earlier reports did not capture per-model DSH versions. The global version
  // is only usable when the row did not override the executable or its search path.
  const version = (report, row) => row.dsh ??
    (row.envKeys?.some(key => /^(DSH_BIN|PATH)$/i.test(key)) ? null : report.environment?.dsh)

  const byModel = model => {
    const rows = Array.isArray(model) ? model : [model]
    return new Map(rows.map(row => [row.model, row]))
  }

  const baseRows = byModel(baseline.rows)
  const nextRows = byModel(candidate.rows)
  if (baseRows.size !== baseline.rows.length || nextRows.size !== candidate.rows.length) throw new Error('duplicate model name')
  if (gate && (!baseRows.size || baseRows.size !== nextRows.size || [...baseRows.keys()].some(k => !nextRows.has(k)))) {
    throw new Error('a gate requires the same non-empty model set')
  }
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
    if (version(baseline, base) !== version(candidate, next)) throw new Error('dsh versions differ for ' + name)
    if (gate) {
      for (const [report, row] of [[baseline, base], [candidate, next]]) {
        const list = report.environment?.configuredTargets?.filter(t => t.name === name)
        if (!report.inputsSha256 || list?.length !== 1 || !list[0].model || !list[0].provider ||
            [version(report, row), report.environment?.dshRegress, row.dshRegress ?? report.environment?.dshRegress]
              .some(ver => !ver || ver === 'unknown')) {
          throw new Error('gate requires verified versions, inputs and model identity for ' + name)
        }
      }
      for (const row of [base, next]) {
        if (row.cases?.some(c => !Number.isInteger(c.samples) || c.retries ||
            c.ok !== (c.samples === c.passedSamples))) throw new Error('ambiguous sample history for ' + name)
      }
    }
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
    if (gate && (maxTokenIncrease != null || maxLatencyIncrease != null)) {
      let violations
      try {
        violations = budgetViolations(base, next, { maxTokenIncrease, maxLatencyIncrease, baseRepeat: baseline.repeat, nextRepeat: candidate.repeat })
      } catch (error) {
        throw new Error('gate budget for ' + name + ': ' + error.message)
      }
      for (const v of violations) {
        regressions.push({ model: name, id: 'budget:' + v.metric })
        const fmt = side => v.metric === 'p95' ? Math.round(side) + 'ms' : String(Math.round(side))
        console.log(`  budget ${v.metric}: ${fmt(v.base)} -> ${fmt(v.next)} (${(v.relative * 100).toFixed(1)}% over ${(v.limit * 100).toFixed(1)}%) FAIL`)
      }
    }
    if (gate && maxSegmentDrop != null) {
      const violations = segmentDropViolations(base, next, { maxSegmentDrop })
      for (const v of violations) {
        regressions.push({ model: name, id: 'segment:' + v.tag })
        console.log(`  segment ${v.tag}: ${(v.base * 100).toFixed(1)}% -> ${(v.next * 100).toFixed(1)}% (drop ${(v.drop * 100).toFixed(1)}% over ${(v.limit * 100).toFixed(1)}%) FAIL`)
      }
    }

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
        if (baseCase.ok && !nextCase.ok) regressions.push({ model: name, id })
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
}

function formatDuration(ms) {
  if (!Number.isFinite(ms)) return '—'
  if (ms < 60_000) return `${(ms / 1000).toFixed(0)}s`
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`
}
