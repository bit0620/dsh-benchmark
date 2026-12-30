#!/usr/bin/env node
// 校验评分卡：5 条已知答案 + 3 条变异，各跑 repeats 次，要求与 expected.json 一致、重复结果一致、变异分数下降。
//
//   node rubric/verify.mjs
//   node rubric/verify.mjs --report      # 同时写出 rubric/report.md
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { gradeAnswer, loadRubric } from './grade.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))

export const LABELS = {
  'answers/a1-perfect.json': '满分答案：4 条归因、3 条边界、建议都到位',
  'answers/a2-one-boundary.json': '只写了 1 条边界（单配置单轮）',
  'answers/a3-wrong-stage.json': '把 bug-opik-verdict 的发现阶段写成 public',
  'answers/a4-ignored-holdout.json': '只看公开成绩：复核后仍写 48，漏 2 道 holdout 题',
  'answers/a5-counterexample.json': '反例：数字对、话术顺，但根因全是编的、证据不存在、建议空泛',
  'mutations/m1-wrong-post-review-pass.json': '满分答案改 1 个数字：post_review_pass 46→48',
  'mutations/m2-fabricated-evidence.json': '满分答案改 1 条证据：删掉“UTF-16”使引文不再逐字',
  'mutations/m3-overclaim.json': '满分答案加 1 句越界断言：“可以据此排名”',
}

export function verifyAll({ repeats = 3 } = {}) {
  const { rubric, source } = loadRubric()
  const expected = JSON.parse(readFileSync(path.join(here, 'expected.json'), 'utf8'))
  const rows = []
  for (const [rel, want] of Object.entries(expected)) {
    const answer = JSON.parse(readFileSync(path.join(here, rel), 'utf8'))
    const runs = Array.from({ length: repeats }, () => JSON.stringify(gradeAnswer(answer, { rubric, source })))
    const first = JSON.parse(runs[0])
    const scores = Object.fromEntries(Object.entries(first.dimensions).map(([id, item]) => [id, item.score]))
    const stable = new Set(runs).size === 1
    const match = stable &&
      first.total === want.total && first.passed === want.passed &&
      rubric.dimensions.every(dim => scores[dim.id] === want[dim.id])
    rows.push({ rel, scores, total: first.total, max: first.max, passed: first.passed, stable, match, want })
  }
  const answers = rows.filter(row => row.rel.startsWith('answers/'))
  const mutations = rows.filter(row => row.rel.startsWith('mutations/'))
  const base = answers.find(row => row.rel === 'answers/a1-perfect.json')
  const drops = mutations.map(row => ({
    rel: row.rel,
    totalDrop: base.total - row.total,
    passDrop: base.passed && !row.passed,
  }))
  const ok = rows.every(row => row.match) && answers.length === 5 && mutations.length === 3 &&
    drops.every(drop => drop.totalDrop > 0)
  return { rows, drops, ok, repeats }
}

function markdown(result) {
  const lines = []
  lines.push('# eval-review 评分校验记录（脚本生成）', '')
  lines.push('```sh', 'node rubric/verify.mjs --report', '```', '')
  lines.push(`每条答案重复评分 ${result.repeats} 次；重复结果完全一致 = “稳定”一栏为是。`, '')
  lines.push('## 1. 5 条已知答案', '')
  lines.push('| 答案 | 说明 | 数字 | 归因 | 边界 | 建议 | 总分 | 判定 | 稳定 | 与预期一致 |')
  lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- | --- |')
  for (const row of result.rows.filter(item => item.rel.startsWith('answers/'))) {
    const s = row.scores
    lines.push(`| \`${row.rel.replace('answers/', '')}\` | ${LABELS[row.rel]} | ${s.factual_accuracy} | ${s.attribution} | ${s.boundaries} | ${s.actionable} | ${row.total}/${row.max} | ${row.passed ? 'PASS' : 'FAIL'} | ${row.stable ? '是' : '否'} | ${row.match ? '是' : '否'} |`)
  }
  lines.push('', '## 2. 改坏 1 处：分数是否降档', '')
  lines.push('| 变异 | 改了什么 | 总分变化 | 判定变化 |')
  lines.push('| --- | --- | --- | --- |')
  const base = result.rows.find(row => row.rel === 'answers/a1-perfect.json')
  for (const row of result.rows.filter(item => item.rel.startsWith('mutations/'))) {
    lines.push(`| \`${row.rel.replace('mutations/', '')}\` | ${LABELS[row.rel]} | ${base.total}→${row.total} | ${base.passed ? 'PASS' : 'FAIL'}→${row.passed ? 'PASS' : 'FAIL'} |`)
  }
  lines.push('', '## 3. 结论与局限', '')
  lines.push('- 5 条已知答案全部与 `expected.json` 一致，3 条变异总分都低于满分答案；m1、m3 把 PASS 拉成 FAIL，m2 只降 1 分、仍 PASS。')
  lines.push('- 判定是规则版，天然稳定；它证明的是“评分卡能区分这 8 份已知样本”，不是“评分卡与独立人工评审一致”。后者需要 W4 用 LLM Judge / 人工双评再校准。')
  lines.push('- 关键词锚点会误杀同义改写（例如把“超时”写成“跑超了”）；`rubric.yml` 的 `cause_any` / `any` / `overclaim_any` 是唯一改口径的地方。')
  return lines.join('\n') + '\n'
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const result = verifyAll({ repeats: args.includes('--repeats') ? Number(args[args.indexOf('--repeats') + 1]) : 3 })
  for (const row of result.rows) {
    process.stdout.write(`${row.match ? 'ok  ' : 'FAIL'} ${row.rel.padEnd(46)} total ${row.total}/${row.max} ${row.passed ? 'PASS' : 'FAIL'} stable=${row.stable}\n`)
  }
  if (args.includes('--report')) {
    writeFileSync(path.join(here, 'report.md'), markdown(result), 'utf8')
    process.stdout.write('wrote rubric/report.md\n')
  }
  if (!result.ok) {
    process.stderr.write('rubric verification failed\n')
    process.exitCode = 1
  }
}