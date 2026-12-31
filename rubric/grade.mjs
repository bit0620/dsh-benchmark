#!/usr/bin/env node
// 规则版 grader：读 rubric.yml + 答案 JSON，按 4 个维度打 0/1/2 分。
//
//   node rubric/grade.mjs rubric/answers/a1-perfect.json
//   node rubric/grade.mjs rubric/answers/a1-perfect.json --json
//
// 规则写在 rubric.yml；本文件只负责执行。没有调用任何模型。
import { readFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '..')

export function loadRubric() {
  const rubric = parseYaml(readFileSync(path.join(here, 'rubric.yml'), 'utf8'))
  const source = readFileSync(path.resolve(repoRoot, rubric.source), 'utf8').replace(/\r\n/g, '\n')
  return { rubric, source }
}

const asText = value => (typeof value === 'string' ? value : '')
const includesAny = (text, list) => (list ?? []).some(keyword => text.includes(keyword))

function collectStrings(value, out = []) {
  if (typeof value === 'string') out.push(value)
  else if (Array.isArray(value)) for (const item of value) collectStrings(item, out)
  else if (value && typeof value === 'object') for (const item of Object.values(value)) collectStrings(item, out)
  return out
}

function gradeMetrics(answer, rubric) {
  const metrics = answer.metrics && typeof answer.metrics === 'object' ? answer.metrics : {}
  const keys = Object.keys(rubric.metrics)
  const hit = keys.filter(key => metrics[key] === rubric.metrics[key])
  const score = hit.length === keys.length ? 2 : hit.length === keys.length - 1 ? 1 : 0
  return { score, reason: `数字 ${hit.length}/${keys.length} 正确${hit.length ? `（${hit.join(', ')}）` : ''}` }
}

// Each failure in full-suite-review.md has a table row and may also have
// a fix note linked to its fixture. Only the prose in those entries is evidence.
function evidenceByTask(source) {
  const excerpts = new Map()
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^\|\s*`([\w.-]+)`\s*\|[^|]*\|\s*(.+?)\s*\|\s*$/) ??
      line.match(/^-\s+\[[^\]]+\]\(\.\.\/fixtures\/([\w.-]+)\/[^)]+\)\s*(.+)$/)
    if (!match) continue
    const [, id, text] = match
    if (!excerpts.has(id)) excerpts.set(id, [])
    excerpts.get(id).push(text)
  }
  return excerpts
}

function gradeAttribution(answer, rubric, source) {
  const failures = Array.isArray(answer.failures) ? answer.failures : []
  const excerpts = evidenceByTask(source)
  const goldIds = new Set(rubric.failures.map(item => item.id))
  const unknown = [...new Set(failures.map(item => item?.id).filter(id => !goldIds.has(id)))]
  let valid = 0
  const bad = []
  for (const gold of rubric.failures) {
    const entry = failures.find(item => item?.id === gold.id)
    if (!entry) { bad.push(`${gold.id}: 缺失`); continue }
    const stageOk = entry.stage === gold.stage
    const causeOk = includesAny(asText(entry.cause), gold.cause_any)
    const evidence = asText(entry.evidence).trim()
    const evidenceOk = evidence.length >= rubric.evidence_min_chars &&
      excerpts.get(gold.id)?.some(text => text.includes(evidence))
    if (stageOk && causeOk && evidenceOk) valid++
    else {
      const why = [!stageOk && 'stage', !causeOk && 'cause', !evidenceOk && 'evidence'].filter(Boolean).join('/')
      bad.push(`${gold.id}: ${why}`)
    }
  }
  let score = valid === rubric.failures.length ? 2 : valid === rubric.failures.length - 1 ? 1 : 0
  if (unknown.length) score = valid === rubric.failures.length ? 1 : 0
  const reason = `${valid}/${rubric.failures.length} 条完全正确` +
    (bad.length ? `；${bad.join('；')}` : '') +
    (unknown.length ? `；多出未知 ID: ${unknown.join(', ')}` : '')
  return { score, reason, unknown }
}

function gradeBoundaries(answer, rubric) {
  const limitations = Array.isArray(answer.limitations) ? answer.limitations.map(asText) : []
  const covered = rubric.boundaries.filter(item => limitations.some(text => includesAny(text, item.any))).map(item => item.id)
  const overclaim = collectStrings(answer).filter(text => includesAny(text, rubric.overclaim_any))
  let score = covered.length >= 2 ? 2 : covered.length === 1 ? 1 : 0
  if (overclaim.length) score = 0
  const reason = `覆盖 ${covered.length}/${rubric.boundaries.length} 条边界${covered.length ? `（${covered.join(', ')}）` : ''}` +
    (overclaim.length ? `；出现越界断言：${overclaim.join(' | ')}` : '')
  return { score, reason }
}

function gradeActionable(answer, rubric) {
  const actions = Array.isArray(answer.next_actions) ? answer.next_actions : []
  const { targets, generic_any: generic, specific_any: specific } = rubric.actionable
  const valid = actions.filter(item => {
    if (!item || typeof item !== 'object') return false
    const target = asText(item.target)
    const action = asText(item.action)
    if (action.trim().length < 4) return false
    const concrete = includesAny(target, targets) || includesAny(action, targets) || includesAny(action, specific)
    const genericOnly = includesAny(action, generic) && !concrete
    return concrete && !genericOnly
  })
  const score = valid.length ? 2 : actions.length ? 1 : 0
  const reason = actions.length
    ? `${valid.length}/${actions.length} 条建议具体可执行`
    : '没有 next_actions'
  return { score, reason }
}

export function gradeAnswer(answer, { rubric, source } = loadRubric()) {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) throw new Error('answer must be a JSON object')
  const dimensions = {}
  dimensions.factual_accuracy = gradeMetrics(answer, rubric)
  dimensions.attribution = gradeAttribution(answer, rubric, source)
  dimensions.boundaries = gradeBoundaries(answer, rubric)
  dimensions.actionable = gradeActionable(answer, rubric)

  const total = Object.values(dimensions).reduce((sum, item) => sum + item.score, 0)
  const dimIds = rubric.dimensions.map(item => item.id)
  const minOk = dimIds.every(id => dimensions[id].score >= rubric.pass.min_each)
  const requiredOk = Object.entries(rubric.pass.require ?? {}).every(([id, min]) => dimensions[id].score >= min)
  const passed = total >= rubric.pass.min_total && minOk && requiredOk
  return { id: rubric.id, dimensions, total, max: rubric.max_total, passed }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const file = args.find(arg => !arg.startsWith('--'))
  if (!file) {
    process.stderr.write('usage: node rubric/grade.mjs <answer.json> [--json]\n')
    process.exit(2)
  }
  const result = gradeAnswer(JSON.parse(readFileSync(path.resolve(file), 'utf8')))
  if (args.includes('--json')) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n')
  } else {
    for (const [id, item] of Object.entries(result.dimensions)) {
      process.stdout.write(`${id.padEnd(18)} ${item.score}/2  ${item.reason}\n`)
    }
    process.stdout.write(`total ${result.total}/${result.max}  ${result.passed ? 'PASS' : 'FAIL'}\n`)
  }
}
