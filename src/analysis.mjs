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
      const wins = left.cases.filter(c => c.ok && !byId.get(c.id).ok).length
      const losses = left.cases.filter(c => !c.ok && byId.get(c.id).ok).length
      pairs.push({ a: left.model, b: right.model, aOnly: wins, bOnly: losses,
        tied: byId.size - wins - losses, delta: (wins - losses) / byId.size })
    }
  }
  return pairs
}

export function enrich(report) {
  for (const row of report.rows) row.analysis = summarizeRow(row, report.repeat)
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
  if (report.pairs?.length) {
    lines.push('', '| A | B | Only A passed | Only B passed | Ties | A − B (pp) |', '| --- | --- | --- | --- | --- | --- |')
    for (const pair of report.pairs) lines.push('| ' + [pair.a, pair.b, pair.aOnly, pair.bOnly, pair.tied, (pair.delta * 100).toFixed(1)].join(' | ') + ' |')
  }
  return lines.join('\n')
}
