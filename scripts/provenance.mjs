#!/usr/bin/env node
/**
 * Provenance check for a dsh-benchmark results.json.
 *
 * Recomputes the suite SHA-256 and the fixtures/prompts digest recorded by the
 * runner, then verifies the recorded overrides (model, profile, envKeys, repeat)
 * and, when a models reference is supplied, that each row still matches the
 * configured model. Prints match / missing / mismatch and exits 1 on any
 * mismatch or unverifiable input, so submitted results cannot silently drift.
 *
 * Usage:
 *   node scripts/provenance.mjs [--json] [--suite <file>] [--models <file>] <results.json>
 */
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { planSuite } from '../src/suites.mjs'

const PACKAGE_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

function resolveSuite(suite, root) {
  if (typeof suite !== 'string' || !suite) throw new Error('results.json has no suite reference')
  for (const candidate of [path.resolve(suite), path.join(root, suite)]) {
    if (existsSync(candidate)) return candidate
  }
  throw new Error('cannot locate suite ' + suite)
}

// Core logic, exported so it can be unit-tested without spawning a process.
export async function verifyProvenance(report, { suiteFile = null, modelsFile = null, root = PACKAGE_ROOT } = {}) {
  const checks = []
  const suiteSpec = suiteFile ?? (report?.suite === 'all' ? 'all' : resolveSuite(report?.suite, root))
  let plan
  try {
    plan = await planSuite(suiteSpec, root, report?.caseIds ?? null)
  } catch (error) {
    checks.push({ kind: 'suite', status: 'missing', detail: 'cannot recompute suite/inputs: ' + error.message })
    return { checks, ok: false }
  }
  checks.push({
    kind: 'suite',
    status: plan.hash === report?.suiteSha256 ? 'match' : 'mismatch',
    detail: `${suiteSpec}: recorded ${report?.suiteSha256 ?? '(none)'} vs recomputed ${plan.hash}`,
  })
  checks.push({
    kind: 'inputs',
    status: plan.inputsHash === report?.inputsSha256 ? 'match' : 'mismatch',
    detail: `fixtures & prompts: recorded ${report?.inputsSha256 ?? '(none)'} vs recomputed ${plan.inputsHash}`,
  })

  const rows = report?.rows
  if (!Array.isArray(rows) || !rows.length) {
    checks.push({ kind: 'overrides', status: 'mismatch', detail: 'no model rows recorded' })
  } else {
    const problems = []
    for (const row of rows) {
      const name = typeof row?.model === 'string' && row.model ? row.model : '(unnamed)'
      if (!row || typeof row.model !== 'string' || !row.model) problems.push(name + ': model')
      if (!row || typeof row.profile !== 'string' || !row.profile) problems.push(name + ': profile')
      if (!row || !Array.isArray(row.envKeys)) problems.push(name + ': envKeys')
    }
    checks.push({
      kind: 'overrides',
      status: problems.length ? 'mismatch' : 'match',
      detail: problems.length ? 'missing ' + problems.join(', ') : rows.length + ' row(s) record model, profile and envKeys',
    })
  }
  if (Number.isInteger(report?.repeat) && report.repeat >= 1) {
    checks.push({ kind: 'repeat', status: 'match', detail: 'repeat = ' + report.repeat })
  } else {
    checks.push({ kind: 'repeat', status: 'mismatch', detail: 'repeat is not a positive integer' })
  }

  if (modelsFile) {
    const models = JSON.parse(await fs.readFile(path.resolve(modelsFile), 'utf8'))
    const byName = new Map((Array.isArray(models) ? models : []).map(m => [m.name, m]))
    for (const row of rows ?? []) {
      const cfg = byName.get(row?.model)
      if (!cfg) {
        checks.push({ kind: 'model:' + row.model, status: 'mismatch', detail: 'not configured in ' + modelsFile })
        continue
      }
      if (cfg.profile && cfg.profile !== row.profile) {
        checks.push({ kind: 'model:' + row.model, status: 'mismatch', detail: 'profile mismatch' })
        continue
      }
      if (cfg.patch) {
        const patch = path.resolve(path.dirname(path.resolve(modelsFile)), cfg.patch)
        if (!existsSync(patch)) {
          checks.push({ kind: 'model:' + row.model, status: 'missing', detail: 'patch missing: ' + patch })
          continue
        }
      }
      checks.push({ kind: 'model:' + row.model, status: 'match', detail: 'configured' })
    }
  }

  return { checks, ok: checks.every(check => check.status === 'match') }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const args = process.argv.slice(2)
  let json = false
  let suiteFile = null
  let modelsFile = null
  while (args.length && args[0].startsWith('--')) {
    const flag = args.shift()
    if (flag === '--json') json = true
    else if (flag === '--suite') suiteFile = args.shift()
    else if (flag === '--models') modelsFile = args.shift()
    else {
      console.error('unknown option: ' + flag)
      process.exit(2)
    }
  }
  const resultsPath = args[0]
  if (!resultsPath || args.length !== 1) {
    console.error('usage: node scripts/provenance.mjs [--json] [--suite <file>] [--models <file>] <results.json>')
    process.exit(2)
  }
  try {
    const report = JSON.parse(await fs.readFile(path.resolve(resultsPath), 'utf8'))
    const { checks, ok } = await verifyProvenance(report, { suiteFile, modelsFile })
    if (json) {
      console.log(JSON.stringify({ ok, checks }, null, 2))
    } else {
      for (const check of checks) {
        const mark = check.status === 'match' ? '✓' : check.status === 'missing' ? '?' : '✗'
        console.log(`${mark} ${check.kind}: ${check.detail}`)
      }
    }
    process.exitCode = ok ? 0 : 1
  } catch (error) {
    console.error('provenance: ' + error.message)
    process.exit(2)
  }
}
