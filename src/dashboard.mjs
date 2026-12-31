// Project only displayable identifiers, numeric metrics and known failure signals.
// No raw result object, environment, location or free-form diagnostics enter the HTML.
import { createHash } from 'node:crypto'
import { failureClusters, summarizeRow } from './analysis.mjs'

const signals = new Map(Object.entries({
  'runner-error': '评测器异常', 'runner-timeout': '整组超时', 'invalid-results': '结果不一致',
  cancelled: '已中止', skipped: '跳过执行', setup: '环境准备失败', execution: '启动异常',
  quota: '额度不足', auth: '鉴权失败', 'rate-limit': '服务限流', 'agent-error': '服务或 Agent 异常',
  'incomplete-cases': '题目记录不完整', 'incomplete-samples': '重复次数不完整',
  'timeout-agent': '作答超时', 'timeout-check': '检查超时', 'timeout-setup': '准备超时',
  'timeout-unknown': '超时', integrity: '固定文件被更改', json: 'JSON 检查失败',
  'test-assertion': '测试断言失败', syntax: '语法错误', 'tool-error': '工具调用错误',
  command: '命令检查失败', file: '文件检查失败', regex: '文本不匹配', exit: '进程异常退出',
}))
const signal = key => signals.get(key) ?? '原因未分类'
const metric = n => Number.isFinite(n) && n >= 0 ? n : null
const clusterText = failures => {
  const labels = { checks: '检查', tool: '工具', timeout: '超时', config: '配置', infra: '基础设施', other: '其他' }
  const parts = Object.entries(failureClusters(failures ?? {})).filter(([, n]) => n > 0).map(([key, n]) => labels[key] + '×' + n)
  return parts.length ? parts.join('、') : ''
}
const packs = {
  基础编程: ['fix-broken-tests', 'scaffold-plugin-bundle', 'plugin-tool-wordcount', 'extract-log-report',
    'retry-client', 'deep-merge', 'map-limit', 'idempotent-migration'],
  多文件任务: ['feature-cli-tags', 'token-budget-router'],
  严格契约: ['usage-rollup', 'portfolio-rebalance', 'junit-escape', 'mock-brain-settings', 'plugin-mcp-bridge'],
}
function category(id) {
  if (id.startsWith('bug-')) return '历史缺陷'
  if (id.startsWith('data-')) return '数据评测'
  if (id.startsWith('tool-')) return '工具调用'
  return Object.keys(packs).find(key => packs[key].includes(id)) ?? '其他任务'
}

function label(text, fallback) {
  if (typeof text !== 'string' || !text.trim() || text.length > 100 ||
      /[<>\x00-\x1f\\@=]|:\/\/|^\/|\b(?:bearer |sk-|gh[pousr]_|github_pat_)/i.test(text)) return fallback
  return text
}

function requireReview(match) {
  if (!match) throw new Error('independent review does not match benchmark results')
}

// Recompute the effect of the review. A missing result cannot turn into a zero
// score, and a public failure cannot be upgraded by an independent test.
function reviewed(row, review, repeat) {
  requireReview(review && review.publicPassed === row.passed && review.total === row.total &&
    Array.isArray(review.cases) && review.covered === review.cases.length)
  const verified = row.submissionSha256 !== undefined
  requireReview(verified === (review.submissionHashesVerified === true))
  const expected = new Map(row.cases.map(c => [c.id, c]))
  const statuses = new Map()
  const diagnostics = new Map()
  let lost = 0
  let pending = 0
  let tested = 0
  for (const c of review.cases) {
    const prior = expected.get(c.id)
    requireReview(prior && c.publicPassed === prior.ok && Array.isArray(c.attempts) &&
      c.attempts.length === repeat && c.attempts.every((a, i) => a.attempt === i + 1))
    expected.delete(c.id)
    if (verified) {
      for (const a of c.attempts) {
        if (a.status === 'public-failure' && !a.sourceSha256) continue
        requireReview(typeof a.sourceSha256 === 'string' && /^[a-f0-9]{64}$/.test(a.sourceSha256) &&
          row.submissionSha256?.[c.id]?.[a.attempt - 1] === a.sourceSha256)
      }
    }
    const late = c.attempts.filter(a => a.diagnostic)
    if (late.length) {
      requireReview(prior.timeouts >= late.length && late.every(a => a.status === 'public-failure'))
      const both = late.filter(a => a.diagnostic.public?.status === 'pass' && a.diagnostic.private?.status === 'pass')
      diagnostics.set(c.id, both.length === late.length ? '超时后代码补测通过，原判保留' : '超时后补测未全部通过')
    }
    const checks = c.attempts.filter(a => a.status !== 'public-failure')
    const passed = checks.length === repeat && checks.every(a => a.status === 'pass')
    requireReview(c.passed === passed && (checks.length === repeat) === prior.ok &&
      (prior.passedSamples == null || checks.length === prior.passedSamples))
    const open = checks.some(a => a.status !== 'pass' && a.status !== 'assertion')
    if (open) pending++
    if (checks.length) tested++
    if (prior.ok && checks.some(a => a.status === 'assertion')) lost++
    statuses.set(c.id, open ? '待复核' : !checks.length ? '未送检' :
      checks.some(a => a.status === 'assertion') ? '未通过' : passed ? '通过' : '部分送检')
  }
  requireReview(!expected.size && tested === review.tested &&
    review.passed === (pending ? null : row.passed - lost))
  return { statuses, diagnostics, pending, tested, verified, passed: review.passed }
}

export function dashboardData(report, holdout) {
  const repeat = report?.repeat ?? 1
  if (report?.benchmark !== 'dsh-benchmark' || typeof report.runId !== 'string' ||
      !/^\d{14,17}$/.test(report.runId) || !Number.isSafeInteger(repeat) || repeat < 1 ||
      !Array.isArray(report.rows) || !report.rows.length ||
      new Set(report.rows.map(r => r.model)).size !== report.rows.length) {
    throw new Error('expected a dsh-benchmark run summary with distinct model names')
  }
  const changed = report.environment?.suiteChangedDuringRun || report.environment?.dshRegressChanged
  const withReview = holdout !== undefined
  if (withReview) requireReview(holdout && holdout.runId === report.runId &&
    ['suiteSha256', 'inputsSha256'].every(k => typeof report[k] === 'string' && report[k] && holdout[k] === report[k]) &&
    Array.isArray(holdout.rows) && holdout.rows.length === report.rows.length)
  const rows = report.rows.map((row, index) => {
    const model = label(row.model, '配置 ' + (index + 1))
    const stats = summarizeRow(row, repeat)
    if (changed || !stats.complete || row.analysis?.complete === false) {
      requireReview(!withReview || holdout.rows.find(r => r.model === row.model)?.excluded === true)
      const excluded = changed ? '题目或评测器在运行期间发生变化' :
        row.error ? signal(row.error) : stats.excluded.map(signal).join('、') || '运行记录不完整'
      return { model, excluded, cases: [] }
    }
    const review = withReview ? reviewed(row, holdout.rows.find(r => r.model === row.model), repeat) : null
    const cases = row.cases.map((c, i) => {
      const unstable = c.flaky === true || (c.passedSamples > 0 && c.passedSamples < c.samples)
      const reasons = Object.entries(c.failures ?? {}).filter(([, n]) => n > 0).map(([k]) => signal(k))
      const timeout = c.timeouts > 0
      return {
        id: label(c.id, '任务 ' + (i + 1)), group: category(c.id), ok: c.ok, unstable, timeout,
        samples: metric(c.samples), successes: metric(c.passedSamples),
        review: review?.statuses.get(c.id) ?? '未覆盖',
        reason: c.ok ? '' : review?.diagnostics.get(c.id) || reasons.join('、') || (timeout ? '超时' : '未记录原因'),
        ms: metric(c.durationMs), tokens: metric(c.tokens),
      }
    })
    return {
      model, total: cases.length, passed: row.passed, unstable: cases.filter(c => c.unstable).length,
      reviewed: review?.passed, pending: review?.pending, tested: review?.tested, verified: review?.verified,
      ms: metric(row.durationMs), tokens: metric(row.tokens), cost: metric(row.cost),
      costPerPassed: row.cost != null && row.passed > 0 ? row.cost / row.passed : null,
      failureProfile: clusterText(stats.failures),
      cases,
    }
  })
  // P2-1: pairwise comparison against the best reference and cost-quality dominance.
  const validRows = rows.filter(row => !row.excluded)
  const rawToRow = new Map(report.rows.map((raw, index) => [raw.model, rows[index]]))
  if (validRows.length > 1 && Array.isArray(report.pairs) && report.pairs.length) {
    const reference = validRows.reduce((best, row) => !best || row.passed / row.total > best.passed / best.total ? row : best, null)
    for (const row of validRows) {
      if (row === reference) continue
      const pair = report.pairs.find(pair =>
        (rawToRow.get(pair.a) === row && rawToRow.get(pair.b) === reference) ||
        (rawToRow.get(pair.b) === row && rawToRow.get(pair.a) === reference))
      if (!pair) continue
      const flipped = rawToRow.get(pair.a) === row
      row.comparison = {
        reference: reference.model,
        delta: flipped ? pair.delta : -pair.delta,
        ci: pair.ci95 ? (flipped ? pair.ci95 : [-pair.ci95[1], -pair.ci95[0]]) : null,
        p: pair.pValue,
        evidence: pair.evidence,
      }
    }
  }
  for (const row of validRows) {
    row.dominated = validRows.some(other => other !== row &&
      other.passed / other.total >= row.passed / row.total &&
      (other.tokens ?? Infinity) <= (row.tokens ?? Infinity) &&
      (other.ms ?? Infinity) <= (row.ms ?? Infinity) &&
      (other.passed / other.total > row.passed / row.total ||
        (other.tokens ?? Infinity) < (row.tokens ?? Infinity) ||
        (other.ms ?? Infinity) < (row.ms ?? Infinity)))
  }
  return { runId: report.runId, repeat, withReview, rows }
}

// This function is embedded in the portable page. It has no external dependencies.
function start({ runId, repeat, withReview, rows }) {
  const byId = id => document.getElementById(id)
  function add(parent, tag, text, cls) {
    const el = document.createElement(tag)
    if (cls) el.className = cls
    if (text != null) el.textContent = text
    parent.append(el)
    return el
  }
  function line(table, titles, row) {
    const tr = row ? table.tBodies[0].insertRow() : table.tHead.insertRow()
    return titles.map(title => {
      if (!row) return add(tr, 'th', title)
      const cell = tr.insertCell()
      cell.dataset.label = title
      return cell
    })
  }
  const time = ms => ms == null ? '—' : ms < 1000 ? Math.round(ms) + ' ms' :
    ms < 60000 ? (ms / 1000).toFixed(1) + ' 秒' : Math.floor(ms / 60000) + ' 分 ' + Math.floor(ms % 60000 / 1000) + ' 秒'
  const count = n => n == null ? '—' : n.toLocaleString('zh-CN')
  const fee = n => n == null ? '—' : n > 0 && n < .0001 ? '< $0.0001' : '$' + n.toFixed(4)
  const valid = rows.filter(row => !row.excluded)
  const groups = new Set()
  const model = byId('model')
  const group = byId('group')
  const state = byId('state')
  const sort = byId('sort')
  const summary = byId('summary')
  const detail = byId('detail')
  const switches = []
  byId('run').textContent = '运行编号 ' + runId
  byId('overview').textContent = valid.length === 1 ? '评测结果' : '模型对比'
  byId('method').textContent = valid.length + ' 组有效配置 · 每道题执行 ' + repeat +
    ' 次' + (repeat > 1 ? '，每次都通过才计为通过。' : '。')
  const titles = ['模型配置', '公开通过率', withReview ? '复核后通过' : '不稳定题数', '总耗时', 'Token', '预估费用', '费用/通过题', '相对基准（95% CI）', '状态']
  line(summary, titles)
  for (const [index, row] of valid.entries()) {
    const [name, rate, review, ms, tokens, cost, per, bench, status] = line(summary, titles, true)
    const button = add(name, 'button', row.model, 'model-link')
    button.type = 'button'
    button.onclick = () => { model.value = model.value === String(index) ? '' : String(index); refresh() }
    switches.push(button)
    model.add(new Option(row.model, String(index)))
    if (row.failureProfile) add(name, 'small', row.failureProfile)
    row.cases.forEach(c => groups.add(c.group))
    const ratio = row.passed / row.total
    add(rate, 'b', Number((ratio * 100).toFixed(1)) + '%')
    add(rate, 'span', row.passed + ' / ' + row.total, 'ratio')
    const bar = add(rate, 'progress')
    bar.value = ratio
    bar.setAttribute('aria-label', row.model + ' 公开通过率')
    if (!withReview) review.textContent = row.unstable
    else if (row.pending) review.textContent = row.pending + ' 题待复核'
    else {
      add(review, 'b', Number((row.reviewed / row.total * 100).toFixed(1)) + '%')
      add(review, 'span', row.reviewed + ' / ' + row.total, 'ratio')
      add(review, 'small', '送检 ' + row.tested + ' 题')
    }
    ms.textContent = time(row.ms)
    tokens.textContent = count(row.tokens)
    cost.textContent = fee(row.cost)
    per.textContent = row.costPerPassed == null ? '—' : fee(row.costPerPassed)
    if (row.comparison) {
      const cmp = row.comparison
      const sign = cmp.delta >= 0 ? '+' : ''
      add(bench, 'b', sign + (cmp.delta * 100).toFixed(1) + ' pp', cmp.evidence === 'confirmed' ? 'ok' : 'insufficient')
      const p = cmp.p == null ? '—' : (cmp.p < 0.001 ? '<0.001' : cmp.p.toFixed(3))
      add(bench, 'span', ' vs ' + cmp.reference + ' · ' + (cmp.evidence === 'confirmed' ? 'p=' + p : '不显著'), 'ratio')
      if (cmp.ci) add(bench, 'small', '95% CI [' + cmp.ci.map(v => (v * 100).toFixed(1)).join(', ') + ']')
    } else {
      bench.textContent = '—'
    }
    if (row.dominated) add(status, 'span', '被支配', 'bad')
  }
  for (const row of rows.filter(r => r.excluded)) {
    add(byId('excluded'), 'p', '未纳入对比　' + row.model + ' · ' + row.excluded)
  }
  if (!valid.length) {
    summary.hidden = true
    byId('explore').hidden = true
    byId('method').textContent = '没有可纳入对比的完整结果。'
    return
  }
  for (const name of groups) group.add(new Option(name, name))
  const packs = [...groups].map(name => {
    const button = add(byId('packs'), 'button')
    button.type = 'button'
    button.onclick = () => {
      group.value = group.value === name ? '' : name
      state.value = ''
      refresh()
    }
    add(button, 'strong', name)
    const score = add(button, 'span')
    const bar = add(button, 'progress')
    bar.setAttribute('aria-label', name + '平均每题耗时，相对于最慢类别')
    return { name, button, score, bar, mean: add(button, 'small') }
  })
  function updatePacks() {
    const current = (model.value ? [valid[Number(model.value)]] : valid).flatMap(row => row.cases)
    const rates = packs.map(({ name, score, button }) => {
      const list = current.filter(c => c.group === name)
      button.hidden = !list.length
      button.setAttribute('aria-pressed', String(group.value === name))
      const pending = list.some(c => c.review === '待复核')
      const passed = list.filter(c => c.ok && c.review !== '未通过').length
      score.textContent = pending ? '待复核' : '通过 ' + passed + ' / ' + list.length
      if (!list.length || list.some(c => c.ms === null)) return null
      return list.reduce((n, c) => n + c.ms, 0) / list.length
    })
    const max = Math.max(1, ...rates)
    packs.forEach(({ bar, mean }, i) => {
      bar.value = rates[i] / max
      mean.textContent = '平均 ' + time(rates[i])
    })
  }
  if (withReview) {
    byId('review-note').hidden = false
    if (valid.some(row => !row.verified)) {
      byId('review-note').textContent += ' 部分原始记录缺少提交文件摘要，复核使用本机留存的答案。'
    }
    state.add(new Option('复核未通过', 'review'))
    state.add(new Option('待复核', 'pending'))
  }
  const columns = ['任务', '模型配置', '公开结果', ...(withReview ? ['独立复核'] : []), '耗时', 'Token', '失败信号']
  line(detail, columns)
  function refresh() {
    updatePacks()
    detail.tBodies[0].replaceChildren()
    let shown = 0
    let failed = 0
    valid.forEach((row, index) => {
      const selected = model.value === String(index)
      switches[index].setAttribute('aria-pressed', String(selected))
      if (model.value && !selected) return
      const cases = sort.value ? [...row.cases].sort((a, b) =>
        (b[sort.value] ?? -1) - (a[sort.value] ?? -1)) : row.cases
      for (const c of cases) {
        const lost = c.review === '未通过'
        const problem = !c.ok || lost
        const matches = { '': true, fail: problem, unstable: c.unstable, timeout: c.timeout,
          review: lost, pending: c.review === '待复核' }
        if ((group.value && c.group !== group.value) || !matches[state.value]) continue
        const cells = line(detail, columns, true)
        const [name, config, outcome] = cells
        add(name, 'strong', c.id)
        add(name, 'small', c.group)
        config.textContent = row.model
        add(outcome, 'span', c.ok ? '通过' : c.unstable ? '不稳定' : '未通过', c.ok ? 'ok' : 'bad')
        if (c.samples > 1) add(outcome, 'small', c.successes + ' / ' + c.samples + ' 次通过')
        if (withReview) add(cells[3], 'span', c.review, lost ? 'bad' : c.review === '通过' ? 'ok' : '')
        cells.at(-3).textContent = time(c.ms)
        cells.at(-2).textContent = count(c.tokens)
        cells.at(-1).textContent = [c.reason, lost ? '复核断言失败' : ''].filter(Boolean).join('、') || '—'
        shown++
        if (problem) failed++
      }
    })
    byId('counts').textContent = shown + ' 条结果 · ' + failed + ' 条未通过'
    detail.hidden = !shown
    byId('empty').hidden = shown > 0
  }
  const storeKey = 'dsh-benchmark-filters-' + runId
  const saveFilters = () => {
    try { localStorage.setItem(storeKey, JSON.stringify({ model: model.value, group: group.value, state: state.value, sort: sort.value })) } catch { /* private mode */ }
  }
  let saved = {}
  try { saved = JSON.parse(localStorage.getItem(storeKey) || '{}') } catch { /* ignore */ }
  if (saved.model) model.value = saved.model
  if (saved.group) group.value = saved.group
  if (saved.state) state.value = saved.state
  if (saved.sort) sort.value = saved.sort
  for (const input of [model, group, state, sort]) input.onchange = () => { saveFilters(); refresh() }
  byId('reset').onclick = () => {
    model.value = group.value = state.value = sort.value = ''
    saveFilters()
    refresh()
  }
  refresh()
}

export function renderDashboard(report, holdout) {
  const json = JSON.stringify(dashboardData(report, holdout)).replaceAll('<', '\\u003c')
  const script = ('(' + start.toString() + ')(' + json + ')').replaceAll('\r\n', '\n')
  const digest = createHash('sha256').update(script).digest('base64')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${digest}'; base-uri 'none'; form-action 'none'">
<title>Agent 评测报告</title>
<style>
*{box-sizing:border-box}
[hidden]{display:none!important}
:root{--ink:#182e34;--muted:#546b71;--accent:#046558;--line:#d9e2e2;--positive:#deefe9}
body{margin:0;background:#f4f7f7;color:var(--ink);font:15px/1.55 system-ui,"Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1160px;margin:auto;padding:32px 28px}
header,.heading,.filters{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}
header{padding-bottom:16px;border-bottom:1px solid var(--line);color:var(--muted);font-size:13px}
header strong{display:flex;align-items:center;gap:10px;letter-spacing:1.3px;color:var(--accent);font-size:14px}
svg{width:26px;height:26px}
h1{margin:20px 0 2px;font-size:clamp(26px,4vw,36px);letter-spacing:-.6px}
p{margin:0;color:var(--muted)}
h2{margin:0;font-size:19px}
section{margin-top:22px;border:1px solid var(--line);border-radius:14px;padding:22px;background:white}
.note,#counts,footer,small{color:var(--muted);font-size:13px}
small{display:block;font-weight:400;margin-top:3px}
table{width:100%;border-collapse:collapse;text-align:left;table-layout:fixed;margin:14px 0 0}
th,td{padding:13px 10px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
th{font-size:13px;background:#f3f7f7;color:#435e64;font-weight:600}
tr:last-child td{border:0}
td{font-size:14px}
#summary th:first-child{width:26%}
#summary th:nth-child(2){width:19%}
#summary :is(td,th):nth-last-child(-n+3),#detail :is(td,th):nth-last-child(2),#detail :is(td,th):nth-last-child(3){text-align:right}
#detail th:first-child{width:22%}
#detail th:nth-child(2){width:20%}
#detail th:last-child{width:16%}
#detail :is(th,td):last-child{padding-left:16px}
tbody tr:hover{background:#fafcfc}
button,select{font:inherit;color:var(--ink);border:1px solid #bdcdce;border-radius:7px;background:white;padding:8px 11px;cursor:pointer}
button:hover,select:hover{border-color:var(--accent)}
button:focus-visible,select:focus-visible{outline:3px solid #319f94;outline-offset:3px}
.model-link{color:var(--accent);border:0;font-weight:650;text-align:left;padding:0;background:transparent;max-width:100%;overflow-wrap:anywhere}
.model-link:is(:hover,[aria-pressed=true]){text-decoration:underline;text-underline-offset:4px}
.ratio{margin-left:10px;color:var(--muted);font-size:13px}
progress{display:block;height:6px;width:95%;border:none;border-radius:8px;margin-top:6px;overflow:hidden;accent-color:var(--accent);background:#dce9e6}
progress::-webkit-progress-bar{background:#dce9e6}
progress::-webkit-progress-value{background:var(--accent)}
#excluded p{margin-top:10px;color:#854117;font-size:14px;border-left:3px solid #cf7939;background:#fff5e9;padding:9px 13px;overflow-wrap:anywhere}
.note{margin-top:12px}
#packs{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));margin-top:18px}
#packs button{padding:12px;text-align:left;border-color:var(--line)}
#packs button:hover,#packs button[aria-pressed=true]{background:#f2faf7;border-color:var(--accent)}
#packs span{display:block;font-size:13px;color:var(--accent);margin:5px 0 10px}
#packs progress{margin:0 0 7px;width:100%;height:7px}
.filters{margin-top:16px;justify-content:flex-start;align-items:flex-end}
label{font-size:13px;font-weight:600;color:var(--muted)}
select{display:block;margin-top:4px;width:100%;font-size:14px;font-weight:400}
label:first-child{width:min(34%,320px)}
label:not(:first-child){width:152px}
#reset{font-size:14px;color:var(--accent)}
#empty{text-align:center;padding:35px 10px 12px}
.ok,.bad{display:inline-block;padding:3px 9px;font-size:13px;border-radius:6px;font-weight:600;white-space:nowrap}
.ok{color:#0a604e;background:var(--positive)}
.bad{color:#9b3518;background:#ffe8dc}
.insufficient{color:var(--muted);font-weight:650}
footer{margin:15px 3px}
@media(max-width:840px){
main{padding:20px 14px}section{padding:16px}
thead{display:none}
table,tbody,tr{display:block}
td,#detail :is(th,td):last-child{display:block;padding:5px 0 5px 94px;border:none;text-align:right;position:relative;min-height:31px}
td:before{content:attr(data-label);position:absolute;left:0;color:var(--muted);font-size:13px}
tr{padding:10px 0;border-top:1px solid var(--line)}
.model-link{text-align:right}
progress{margin-left:auto;max-width:170px}
.filters{display:grid;grid-template-columns:1fr 1fr;gap:10px}
label:first-child,label:not(:first-child){width:100%;min-width:0}
label:first-child{grid-column:1/-1}
#reset{grid-column:1/-1}
select,button{min-height:40px}.model-link{min-height:unset}
}
</style>
</head>
<body><main>
<header><strong><svg viewBox="0 0 26 26" aria-hidden="true"><rect width="26" height="26" rx="6" fill="currentColor"/><path stroke="white" stroke-width="3" d="M7 20V13 M13 20V6 M19 20V10"/></svg>DSH BENCHMARK</strong><span id="run"></span></header>
<h1>Agent 评测报告</h1><p id="method"></p>
<section>
<div class="heading"><h2 id="overview">评测结果</h2><span class="note">点击配置名筛选下方明细</span></div>
<table id="summary" aria-label="按模型配置汇总"><thead></thead><tbody></tbody></table>
<div id="excluded"></div>
<p class="note" id="review-note" hidden>只复核通过公开测试的作答。公开测试未通过的题保留原判，复核未完成时暂不计算最终通过数。</p>
<p class="note">总耗时和费用按整组统计，筛选只影响下方明细。费用按配置单价估算，单位为美元。</p>
</section>
<section id="explore">
<div class="heading"><h2>哪类任务最耗时？</h2><span class="note">条形表示平均每题耗时，点击类别筛选</span></div>
<div id="packs"></div>
<p class="note">按所选模型统计，重复执行的耗时相加。并发运行时，各题耗时之和可能超过总耗时。</p>
<hr style="border:0;border-top:1px solid var(--line);margin:20px 0">
<div class="heading"><h2>逐题结果</h2><span id="counts" aria-live="polite"></span></div>
<div class="filters">
<label>模型配置<select id="model"><option value="">全部配置</option></select></label>
<label>任务类别<select id="group"><option value="">全部类别</option></select></label>
<label>结果<select id="state"><option value="">全部结果</option><option value="fail">未通过</option><option value="unstable">不稳定</option><option value="timeout">超时</option></select></label>
<label>组内排序<select id="sort"><option value="">题库顺序</option><option value="ms">耗时最长优先</option><option value="tokens">Token 最多优先</option></select></label>
<button type="button" id="reset">重置筛选</button>
</div>
<table id="detail" aria-label="任务明细"><thead></thead><tbody></tbody></table>
<p id="empty" hidden>没有符合筛选条件的任务。</p>
</section>
<footer>每条结果对应一组配置在一道题上的表现。重复执行时有成功也有失败的题记为不稳定。破折号表示没有可用记录。</footer>
</main><script>${script}</script></body>
</html>\n`
}
