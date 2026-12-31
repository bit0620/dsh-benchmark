// Only export allow-listed metrics. Never put raw shell output, prompts or tool arguments in summaries.
function count(values) {
  const result = {}
  for (const value of values) result[value] = (result[value] ?? 0) + 1
  return result
}

export function classify(attempt) {
  if (attempt.skipped) return 'skipped'
  if (attempt.ok) return null
  if (attempt.aborted) return 'cancelled'
  if (attempt.timedOut) {
    if (['setup', 'agent', 'check'].includes(attempt.timeoutStage)) return 'timeout-' + attempt.timeoutStage
    return 'timeout-unknown'
  }
  if (attempt.setupOk === false) return 'setup'
  if (attempt.error) return 'execution'
  const reason = attempt.terminalReason
  if ((reason?.kind ?? reason) === 'error') {
    const message = String(reason?.error?.message ?? '')
    if (/insufficient_quota|usage limit reached|quota exceeded/i.test(message)) return 'quota'
    if (/\b429\b|rate[_ -]?limit/i.test(message)) return 'rate-limit'
    if (/\b(401|403)\b|no api key|authentication/i.test(message)) return 'auth'
    return 'agent-error'
  }
  const failed = (attempt.checks ?? []).filter(c => c.type !== 'judge' && !c.skipped && c.ok === false)
  if (failed.some(c => c.type === 'file_sha256')) return 'integrity'
  if (failed.some(c => c.type === 'json')) return 'json'
  // An agent can recover from a failed tool call. A concrete grading failure
  // is stronger evidence than a non-zero count of intermediate tool errors.
  const commands = failed.filter(c => c.type === 'command')
  if (commands.some(c => /\b(?:ENOENT|not recognized|command not found|spawn)\b/i.test(c.detail ?? ''))) return 'config'
  if (commands.some(c => /\b(?:ERR_ASSERTION|AssertionError)\b/.test(c.detail ?? ''))) return 'test-assertion'
  if (commands.some(c => /\bSyntaxError\b/.test(c.detail ?? ''))) return 'syntax'
  if (attempt.toolErrorCount > 0 || attempt.toolCalls?.some(c => c.status === 'error')) return 'tool-error'
  if (failed.some(c => c.type === 'command')) return 'command'
  if (failed.some(c => c.type?.startsWith('file_'))) return 'file'
  if (failed.some(c => c.type === 'regex')) return 'regex'
  if (attempt.exitCode != null && attempt.exitCode !== 0) return 'exit'
  return 'unknown'
}

export function caseRows(detail) {
  return detail.cases.map(item => {
    const attempts = item.attempts ?? []
    const groups = count(attempts.map(classify).filter(Boolean))
    if (item.error || (!item.ok && !item.skipped && attempts.length === 0)) groups.execution = 1
    const samples = attempts.filter(a => !a.skipped && !a.retry)
    const passed = samples.filter(a => a.ok === true).length
    const failedChecks = attempts.flatMap(a => (a.checks ?? [])
      .filter(c => !c.skipped && c.type !== 'judge' && c.ok === false)
      .map(c => ['command', 'file_exists', 'file_contains', 'file_not_contains', 'file_matches', 'file_sha256', 'json', 'regex'].includes(c.type) ? c.type : 'other'))
    return {
      id: item.id, ok: item.ok, skipped: !!item.skipped, flaky: !!item.flaky, passRate: item.passRate,
      durationMs: attempts.reduce((total, a) => total + (a.durationMs ?? 0), 0),
      tokens: attempts.reduce((total, a) => total + (a.usage?.totalTokens ?? 0), 0),
      timeouts: attempts.filter(a => a.timedOut).length,
      samples: samples.length, passedSamples: passed, retries: attempts.filter(a => a.retry > 0).length,
      toolErrors: attempts.reduce((total, a) => total + (a.toolErrorCount ?? 0), 0),
      failures: groups, failedChecks: count(failedChecks),
      sampleMs: samples.map(a => a.durationMs).filter(ms => Number.isFinite(ms) && ms >= 0),
    }
  })
}

// Binomial Wilson score interval. Cases are the unit, never individual repeat attempts.
export function wilson95(passed, total) {
  if (!Number.isInteger(total) || !Number.isInteger(passed) || total < 1 || passed < 0 || passed > total) return null
  const z = 1.959963984540054
  const p = passed / total
  const center = p + z * z / (2 * total)
  const width = z * Math.sqrt((p * (1 - p) + z * z / (4 * total)) / total)
  const scale = 1 + z * z / total
  return [passed === 0 ? 0 : (center - width) / scale, passed === total ? 1 : (center + width) / scale]
}

// Exact two-sided binomial sign test on discordant pairs (McNemar-equivalent).
// p = 2 * P(X <= min(aOnly,bOnly) | X ~ Binomial(aOnly+bOnly, 0.5)), capped at 1.
// All-tied gives n = 0 and p = 1 by convention.
export function signTest(aOnly, bOnly) {
  if (!Number.isInteger(aOnly) || !Number.isInteger(bOnly) || aOnly < 0 || bOnly < 0) return null
  const n = aOnly + bOnly
  if (n === 0) return 1
  const k = Math.min(aOnly, bOnly)
  let cumulative = 0
  // Iterative PMF: P(X = i) = C(n, i) * 0.5^n, summed over i = 0..k.
  for (let i = 0; i <= k; i++) {
    let comb = 1
    for (let j = 1; j <= i; j++) comb *= (n - j + 1) / j
    cumulative += comb * Math.pow(0.5, n)
  }
  return Math.min(1, 2 * cumulative)
}

// Deterministic PRNG so bootstrap intervals are reproducible across runs.
function mulberry32(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Paired bootstrap 95% CI on delta = (aOnly - bOnly) / n, resampling cases with replacement.
// aOk/bOk are aligned per-case booleans; unmatched cases must be filtered upstream.
export function pairedBootstrapDelta(aOk, bOk, { iterations = 10000, seed = 0x9e3779b9 } = {}) {
  const n = aOk.length
  if (n !== bOk.length || n === 0) return null
  const rng = mulberry32(seed)
  const deltas = new Float64Array(iterations)
  for (let iter = 0; iter < iterations; iter++) {
    let aOnly = 0
    let bOnly = 0
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(rng() * n)
      if (aOk[idx] && !bOk[idx]) aOnly++
      else if (!aOk[idx] && bOk[idx]) bOnly++
    }
    deltas[iter] = (aOnly - bOnly) / n
  }
  deltas.sort()
  const quantile = q => deltas[Math.min(deltas.length - 1, Math.max(0, Math.round(q * (deltas.length - 1))))]
  return [quantile(0.025), quantile(0.975)]
}

// 'confirmed' (p < alpha), 'insufficient' (p >= alpha but not all-tied), 'tied' (no discordant pairs).
export function evidenceOf(pValue, aOnly, bOnly, alpha = 0.05) {
  if (aOnly === 0 && bOnly === 0) return 'tied'
  return pValue < alpha ? 'confirmed' : 'insufficient'
}

// Relative budget check for the gate: candidate must not exceed the baseline by more
// than the given fraction. Throws when a required metric is unavailable so CI fails
// closed instead of silently passing. Returns the list of exceeded budgets (empty = pass).
export function budgetViolations(baseRow, nextRow, {
  maxTokenIncrease = null, maxLatencyIncrease = null, baseRepeat = 1, nextRepeat = 1,
} = {}) {
  if (maxTokenIncrease == null && maxLatencyIncrease == null) return []
  const base = summarizeRow(baseRow, baseRepeat)
  const next = summarizeRow(nextRow, nextRepeat)
  const relative = (from, to) => from > 0 ? (to - from) / from : (to > 0 ? Infinity : 0)
  const violations = []
  if (maxTokenIncrease != null) {
    if (!Number.isFinite(baseRow.tokens) || !Number.isFinite(nextRow.tokens)) {
      throw new Error('token usage unavailable on one side')
    }
    const delta = relative(baseRow.tokens, nextRow.tokens)
    if (delta > maxTokenIncrease) violations.push({ metric: 'tokens', base: baseRow.tokens, next: nextRow.tokens, relative: delta, limit: maxTokenIncrease })
  }
  if (maxLatencyIncrease != null) {
    if (!Number.isFinite(base.p95Ms) || !Number.isFinite(next.p95Ms)) {
      throw new Error('p95 latency unavailable on one side')
    }
    const delta = relative(base.p95Ms, next.p95Ms)
    if (delta > maxLatencyIncrease) violations.push({ metric: 'p95', base: base.p95Ms, next: next.p95Ms, relative: delta, limit: maxLatencyIncrease })
  }
  return violations
}

// Group a row's cases by tag and report per-segment pass rates. Untagged cases
// fall back to a single `default` bucket so partial regressions are never hidden.
export function bySegment(row) {
  const segments = {}
  for (const c of row.cases ?? []) {
    const tags = Array.isArray(c.tags) && c.tags.length ? c.tags : ['default']
    for (const tag of tags) {
      const segment = segments[tag] ?? (segments[tag] = { passed: 0, total: 0 })
      segment.total++
      if (c.ok) segment.passed++
    }
  }
  return Object.entries(segments).map(([tag, segment]) => ({
    tag, passed: segment.passed, total: segment.total,
    passRate: segment.total ? segment.passed / segment.total : null,
  }))
}

// Gate helper: which tags dropped by more than maxSegmentDrop (in pass-rate
// fraction). Only tags present on both sides are compared; single-side tags are
// skipped rather than treated as a regression.
export function segmentDropViolations(base, next, { maxSegmentDrop = null } = {}) {
  if (maxSegmentDrop == null) return []
  const baseSegments = new Map(bySegment(base).map(segment => [segment.tag, segment]))
  const nextSegments = new Map(bySegment(next).map(segment => [segment.tag, segment]))
  const violations = []
  for (const [tag, baseSegment] of baseSegments) {
    const nextSegment = nextSegments.get(tag)
    if (!nextSegment || baseSegment.passRate == null || nextSegment.passRate == null) continue
    const drop = baseSegment.passRate - nextSegment.passRate
    if (drop > maxSegmentDrop) violations.push({ tag, base: baseSegment.passRate, next: nextSegment.passRate, drop, limit: maxSegmentDrop })
  }
  return violations
}

// #3: cluster failure signals into a small set of actionable buckets.
const failureBucket = key => {
  if (['test-assertion', 'syntax', 'json', 'integrity', 'command', 'file', 'regex', 'exit'].includes(key)) return 'checks'
  if (key === 'tool-error') return 'tool'
  if (key.startsWith('timeout')) return 'timeout'
  if (['config'].includes(key)) return 'config'
  if (['cancelled', 'skipped', 'setup', 'execution', 'auth', 'quota', 'rate-limit', 'agent-error', 'runner-error', 'runner-timeout', 'invalid-results'].includes(key)) return 'infra'
  return 'other'
}
export function failureClusters(failures = {}) {
  const clusters = { checks: 0, tool: 0, timeout: 0, config: 0, infra: 0, other: 0 }
  for (const [key, count] of Object.entries(failures)) {
    if (count > 0) clusters[failureBucket(key)] += count
  }
  return clusters
}

// #1: `candidate` is Pareto-dominated when another entry has an equal-or-better
// pass rate and equal-or-lower tokens and time, strictly better on one of them.
export function isDominated(candidate, entries) {
  const rate = candidate.passRate ?? 0
  const tokens = candidate.tokens ?? Infinity
  const ms = candidate.ms ?? Infinity
  return entries.some(other => other !== candidate &&
    (other.passRate ?? 0) >= rate &&
    (other.tokens ?? Infinity) <= tokens &&
    (other.ms ?? Infinity) <= ms &&
    ((other.passRate ?? 0) > rate ||
      (other.tokens ?? Infinity) < tokens ||
      (other.ms ?? Infinity) < ms))
}

// #4: flag values outside 1.5 x IQR as anomalous trials (index + value).
export function iqrOutliers(values) {
  const finite = [...values].filter(value => Number.isFinite(value)).sort((a, b) => a - b)
  if (finite.length < 4) return []
  const quantile = q => finite[Math.min(finite.length - 1, Math.max(0, Math.round(q * (finite.length - 1))))]
  const q1 = quantile(0.25)
  const q3 = quantile(0.75)
  const iqr = q3 - q1
  const lo = q1 - 1.5 * iqr
  const hi = q3 + 1.5 * iqr
  const outliers = []
  finite.forEach((value, index) => {
    if (value < lo || value > hi) outliers.push({ index, value })
  })
  return outliers
}

export function summarizeRow(row, expectedRepeat) {
  if (row.error) return { failures: { [row.error]: 1 }, complete: false }
  const cases = row.cases ?? []
  const covered = cases.length > 0 && cases.length === row.total &&
    new Set(cases.map(c => c.id)).size === cases.length &&
    cases.every(c => typeof c.ok === 'boolean' && !c.skipped && typeof c.id === 'string') &&
    cases.filter(c => c.ok).length === row.passed
  const hasSamples = covered && cases.every(c => Number.isInteger(c.samples) && c.samples > 0 &&
    Number.isInteger(c.passedSamples) && c.passedSamples >= 0 && c.passedSamples <= c.samples)
  const sum = key => cases.reduce((total, c) => total + (c[key] ?? 0), 0)
  const ms = cases.flatMap(c => c.sampleMs ?? []).sort((a, b) => a - b)
  const quantile = q => ms[Math.ceil(ms.length * q) - 1] ?? null
  const failures = {}
  for (const c of cases) {
    const reasons = c.failures ?? (c.ok ? {} : { 'unclassified-case': 1 })
    for (const [key, n] of Object.entries(reasons)) failures[key] = (failures[key] ?? 0) + n
  }
  const legacy = cases.every(c => c.samples === undefined)
  const samplingOk = legacy || (hasSamples && cases.every(c => expectedRepeat == null || c.samples === expectedRepeat))
  const infra = ['cancelled', 'skipped', 'execution', 'setup', 'auth', 'quota', 'rate-limit', 'agent-error']
    .filter(key => failures[key] > 0)
  const excluded = [...infra]
  if (!covered) excluded.push('incomplete-cases')
  if (!samplingOk) excluded.push('incomplete-samples')
  const complete = excluded.length === 0
  return {
    complete, excluded, failures, caseWilson95: complete ? wilson95(row.passed, row.total) : null,
    samples: hasSamples ? sum('samples') : null, passedSamples: hasSamples ? sum('passedSamples') : null,
    samplePassRate: hasSamples ? sum('passedSamples') / sum('samples') : null,
    repeatCases: hasSamples ? cases.filter(c => c.samples > 1).length : null,
    unstableCases: hasSamples ? cases.filter(c => c.passedSamples > 0 && c.passedSamples < c.samples).length : null,
    retries: hasSamples ? sum('retries') : null, toolErrors: cases.every(c => c.toolErrors != null) ? sum('toolErrors') : null,
    p50Ms: quantile(0.5), p95Ms: quantile(0.95),
  }
}

export function comparisons(report) {
  if (report.environment?.suiteChangedDuringRun || report.environment?.dshRegressChanged) return []
  const pairs = []
  const rows = report.rows.filter(row => summarizeRow(row, report.repeat).complete)
  for (const [i, left] of rows.entries()) {
    for (const right of rows.slice(i + 1)) {
      const byId = new Map(right.cases.map(item => [item.id, item]))
      if (byId.size !== left.cases.length || left.cases.some(c => !byId.has(c.id))) continue
      if (left.dshRegress && right.dshRegress && left.dshRegress !== right.dshRegress) continue
      if (left.cases.some(c => c.samples !== byId.get(c.id).samples || c.retries !== byId.get(c.id).retries)) continue
      const aligned = left.cases.map(item => ({ aOk: !!item.ok, bOk: !!byId.get(item.id).ok }))
      const aOnly = aligned.filter(pair => pair.aOk && !pair.bOk).length
      const bOnly = aligned.filter(pair => !pair.aOk && pair.bOk).length
      const n = aligned.length
      const pValue = signTest(aOnly, bOnly)
      pairs.push({
        a: left.model, b: right.model, aOnly, bOnly, tied: n - aOnly - bOnly,
        delta: (aOnly - bOnly) / n, n, pValue,
        ci95: pairedBootstrapDelta(aligned.map(pair => pair.aOk), aligned.map(pair => pair.bOk)),
        evidence: evidenceOf(pValue, aOnly, bOnly),
      })
    }
  }
  const comparisons = pairs.length
  for (const pair of pairs) {
    pair.comparisons = comparisons
    pair.pValueAdjusted = comparisons > 1 ? Math.min(1, pair.pValue * comparisons) : pair.pValue
    pair.evidenceAdjusted = comparisons > 1 ? evidenceOf(pair.pValueAdjusted, pair.aOnly, pair.bOnly) : pair.evidence
  }
  return pairs
}

export function enrich(report) {
  for (const row of report.rows) {
    row.analysis = summarizeRow(row, report.repeat)
    row.analysis.segments = bySegment(row)
  }
  report.pairs = comparisons(report)
  return report
}

const pct = value => (value * 100).toFixed(1) + '%'
export function analysisMarkdown(report) {
  const lines = [
    '## Reliability · 稳定性与失败信号', '',
    '| Model | Strict cases · 95% Wilson | Passed samples | Unstable / repeated | p50 / p95 (s) | Tool errors | Failure signals |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ]
  for (const row of report.rows) {
    const a = row.analysis ?? summarizeRow(row, report.repeat)
    const interval = a.caseWilson95?.map(pct).join(' – ') ?? '—'
    const samples = a.samples ? a.passedSamples + '/' + a.samples : '—'
    const unstable = a.repeatCases ? a.unstableCases + '/' + a.repeatCases : '—'
    const latency = a.p50Ms == null ? '—' : [a.p50Ms, a.p95Ms].map(ms => (ms / 1000).toFixed(1)).join(' / ')
    const signals = Object.entries(a.failures).map(([k, v]) => k + ' × ' + v).join(', ') || '—'
    lines.push('| ' + [row.model, interval, samples, unstable, latency, a.toolErrors ?? '—', signals].join(' | ') + ' |')
  }
  lines.push('', 'Wilson intervals use strict outcomes for the selected tasks. Samples exclude retries. Failure labels describe observed signals only.')
  for (const row of report.rows) {
    if (row.analysis?.excluded?.length) lines.push('', '- ' + row.model + ' excluded from comparisons · ' + row.analysis.excluded.join(', '))
    for (const c of row.cases ?? []) {
      if (c.ok) continue
      const samples = c.samples ? ' · ' + c.passedSamples + '/' + c.samples + ' samples passed' : ''
      lines.push('- ' + row.model + ' · ' + c.id + (c.flaky ? ' (flaky)' : '') + samples + ' · ' + (Object.keys(c.failures ?? {}).join(', ') || 'unclassified'))
    }
  }
  if (report.rows.some(row => (row.analysis?.segments?.length ?? 0) > 0)) {
    lines.push('', '## Segments · 分维度通过率', '', '| Model | Segment | Passed / Total | Pass rate |', '| --- | --- | --- | --- |')
    for (const row of report.rows) {
      for (const segment of row.analysis?.segments ?? []) {
        lines.push('| ' + [row.model, segment.tag, segment.passed + '/' + segment.total, pct(segment.passRate)].join(' | ') + ' |')
      }
    }
    lines.push('', 'Segments use case tags; untagged cases fall back to `default`.')
  }
  if (report.pairs?.length) {
    lines.push('', '| A | B | Only A | Only B | Ties | A − B (pp) | 95% CI (pp) | p | Evidence |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
    for (const pair of report.pairs) {
      const ci = pair.ci95 ? [pair.ci95[0] * 100, pair.ci95[1] * 100].map(v => v.toFixed(1)).join(' – ') : '—'
      const p = pair.pValue < 0.001 ? '<0.001' : pair.pValue.toFixed(3)
      const label = { confirmed: '✅ confirmed', insufficient: '⚠️ insufficient', tied: '— tied' }[pair.evidence]
      lines.push('| ' + [pair.a, pair.b, pair.aOnly, pair.bOnly, pair.tied, (pair.delta * 100).toFixed(1), ci, p, label].join(' | ') + ' |')
    }
    const alpha = 0.05 / report.pairs.length
    lines.push('', 'Pairwise tests are exact two-sided binomial sign tests on discordant cases; the interval is a paired bootstrap (10k resamples, fixed seed). p < 0.05 marks a confirmed difference. With ' + report.pairs.length + ' comparisons the Bonferroni-adjusted threshold is p < ' + alpha.toFixed(3) + '. On a 50-task round a 2–4 task gap is never significant — the smallest significant discordance is 6:0 (p = 0.031).')
  }
  return lines.join('\n')
}
