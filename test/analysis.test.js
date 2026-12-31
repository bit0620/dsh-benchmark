import assert from 'node:assert/strict'
import test from 'node:test'
import { bySegment, caseRows, classify, comparisons, enrich, evidenceOf, failureClusters, iqrOutliers, isDominated, pairedBootstrapDelta, segmentDropViolations, signTest, summarizeRow, wilson95 } from '../src/analysis.mjs'

test('Wilson interval uses case units and handles small samples', () => {
  assert.deepEqual(wilson95(0, 0), null)
  assert.equal(wilson95(-1, 1), null)
  assert.equal(wilson95(0, 3)[0], 0)
  assert.equal(wilson95(3, 3)[1], 1)
  const [low, high] = wilson95(7, 8)
  assert.ok(Math.abs(low - 0.5291118) < 0.00001)
  assert.ok(Math.abs(high - 0.9775825) < 0.00001)
})

test('separates errors from check failures without exposing arbitrary output', () => {
  for (const stage of ['setup', 'agent', 'check']) assert.equal(classify({ timedOut: true, timeoutStage: stage }), 'timeout-' + stage)
  assert.equal(classify({ timedOut: true }), 'timeout-unknown')
  assert.equal(classify({ aborted: true, timedOut: true }), 'cancelled')
  assert.equal(classify({ skipped: true }), 'skipped')
  assert.equal(classify({ setupOk: false }), 'setup')
  assert.equal(classify({ error: 'launch failed' }), 'execution')
  assert.equal(classify({ ok: true, toolErrorCount: 1 }), null)
  assert.equal(classify({ checks: [{ type: 'command', ok: false }] }), 'command')
  assert.equal(classify({ checks: [{ type: 'json', ok: false }, { type: 'command', ok: false }] }), 'json')
  assert.equal(classify({ toolErrorCount: 1, checks: [{ type: 'command', ok: false }] }), 'tool-error')
  assert.equal(classify({ toolErrorCount: 4, checks: [{ type: 'command', ok: false, detail: 'AssertionError [ERR_ASSERTION]' }] }), 'test-assertion')
  assert.equal(classify({ checks: [{ type: 'command', ok: false, detail: 'SyntaxError: unexpected identifier' }] }), 'syntax')
  assert.equal(classify({ checks: [{ type: 'command', ok: false, detail: 'spawn ENOENT' }] }), 'config')
  assert.equal(classify({ checks: [{ type: 'command', ok: false, detail: 'not recognized as an internal or external command' }] }), 'config')
  assert.equal(classify({ toolErrorCount: 1, checks: [{ type: 'file_sha256', ok: false }] }), 'integrity')
  assert.equal(classify({ checks: [{ type: 'judge', ok: false }] }), 'unknown')
  const reason = message => ({ terminalReason: { kind: 'error', error: { message } } })
  assert.equal(classify(reason('429')), 'rate-limit')
  assert.equal(classify(reason('429 insufficient_quota')), 'quota')
  assert.equal(classify(reason('401')), 'auth')
  assert.equal(classify(reason('transport closed')), 'agent-error')
})

test('retries never create new samples or hide failures', () => {
  const cases = caseRows({ cases: [{ id: 'tool', ok: false, flaky: true, attempts: [
    { ok: false, durationMs: 1000, timedOut: true, timeoutStage: 'agent', finalText: 'private' },
    { ok: true, retry: 1, durationMs: 40, usage: { totalTokens: 50 } },
    { ok: true, retry: 0, durationMs: 100, usage: { totalTokens: 150 } },
  ] }] })
  assert.equal(JSON.stringify(cases).includes('private'), false)
  assert.equal(cases[0].tokens, 200)
  const stats = summarizeRow({ total: 1, passed: 0, cases })
  assert.deepEqual(stats.failures, { 'timeout-agent': 1 })
  assert.deepEqual([stats.samples, stats.passedSamples, stats.unstableCases, stats.retries], [2, 1, 1, 1])
  assert.deepEqual([stats.p50Ms, stats.p95Ms], [100, 1000])
  assert.deepEqual(stats.caseWilson95, wilson95(0, 1))
})

test('pairs align by ID, reject drift, missing cases and unmatched repeat counts', () => {
  const a = { model: 'A', total: 2, passed: 1, cases: [{ id: 'x', ok: true }, { id: 'y', ok: false }] }
  const b = { model: 'B', total: 2, passed: 2, cases: [{ id: 'y', ok: true }, { id: 'x', ok: true }] }
  const report = enrich({ rows: [a, b, { model: 'C', error: 'runner-timeout' }] })
  assert.equal(report.pairs.length, 1)
  const pair = report.pairs[0]
  assert.equal(pair.a, 'A')
  assert.equal(pair.b, 'B')
  assert.deepEqual([pair.aOnly, pair.bOnly, pair.tied, pair.delta, pair.n], [0, 1, 1, -0.5, 2])
  assert.equal(pair.pValue, 1)
  assert.equal(pair.evidence, 'insufficient')
  assert.equal(a.analysis.samples, null)
  assert.deepEqual(comparisons({ ...report, environment: { suiteChangedDuringRun: true } }), [])
  assert.deepEqual(comparisons({ ...report, environment: { dshRegressChanged: true } }), [])
  b.cases[0].samples = 2
  assert.deepEqual(comparisons(report), [])
  b.cases[0].samples = undefined
  b.cases[0].id = 'z'
  assert.deepEqual(comparisons(report), [])
  b.cases[0].skipped = true
  assert.equal(summarizeRow(b).caseWilson95, null)
})

test('quota, launch errors and missing first attempts are diagnostics only', () => {
  const base = { model: 'A', total: 1, passed: 0, cases: [{ id: 'a', ok: false, samples: 1, passedSamples: 0 }] }
  const good = { model: 'B', total: 1, passed: 1, cases: [{ id: 'a', ok: true, samples: 1, passedSamples: 1 }] }
  assert.equal(summarizeRow(base, 3).complete, false)
  assert.equal(summarizeRow({ ...base, cases: [{ ...base.cases[0], samples: 0 }] }).complete, false)
  for (const signal of ['execution', 'auth', 'quota', 'rate-limit', 'agent-error']) {
    const row = structuredClone(base)
    row.cases[0].failures = { [signal]: 1 }
    const report = enrich({ rows: [row, good], repeat: 1 })
    assert.equal(row.analysis.complete, false)
    assert.equal(row.analysis.caseWilson95, null)
    assert.deepEqual(report.pairs, [])
  }
  base.cases[0].failures = { 'timeout-agent': 1 }
  assert.equal(enrich({ rows: [base, good], repeat: 1 }).pairs.length, 1)
})

test('sign test is an exact two-sided binomial threshold', () => {
  assert.equal(signTest(0, 0), 1)
  assert.equal(signTest(6, 0), 0.03125)
  assert.equal(signTest(5, 0), 0.0625)
  assert.equal(signTest(0, 6), 0.03125)
  assert.equal(signTest(4, 2), signTest(2, 4))
  assert.equal(signTest(-1, 2), null)
})

test('evidence labels follow the exact sign-test threshold', () => {
  assert.equal(evidenceOf(signTest(6, 0), 6, 0), 'confirmed')
  assert.equal(evidenceOf(signTest(5, 0), 5, 0), 'insufficient')
  assert.equal(evidenceOf(1, 0, 0), 'tied')
  assert.equal(evidenceOf(0.01, 3, 1), 'confirmed')
})

test('paired bootstrap CI straddles the observed delta with the same sign', () => {
  const aOk = []
  const bOk = []
  for (let i = 0; i < 50; i++) {
    if (i < 30) { aOk.push(true); bOk.push(false) }
    else { aOk.push(true); bOk.push(true) }
  }
  const delta = (aOk.filter((v, i) => v && !bOk[i]).length - aOk.filter((v, i) => !v && bOk[i]).length) / aOk.length
  const ci = pairedBootstrapDelta(aOk, bOk)
  assert.equal(ci.length, 2)
  assert.ok(ci[0] <= delta && delta <= ci[1])
  assert.ok(ci[0] > 0, 'a clearly positive effect keeps its lower bound above zero')
  assert.ok(ci[0] < delta && delta < ci[1])
  assert.deepEqual(pairedBootstrapDelta([], []), null)
})

test('comparisons attach significance, bootstrap interval and Bonferroni-adjusted evidence', () => {
  const cases = (winner) => Array.from({ length: 10 }, (_, i) => ({ id: 'c' + i, ok: i < 6 ? winner === 'A' : true }))
  const a = { model: 'A', total: 10, passed: 10, cases: cases('A') }
  const b = { model: 'B', total: 10, passed: 4, cases: cases('B') }
  const c = { model: 'C', total: 10, passed: 10, cases: cases('A') }
  const report = enrich({ rows: [a, b, c] })
  const ab = report.pairs.find(pair => pair.a === 'A' && pair.b === 'B')
  assert.equal(ab.aOnly, 6)
  assert.equal(ab.bOnly, 0)
  assert.equal(ab.pValue, 0.03125)
  assert.equal(ab.evidence, 'confirmed')
  assert.equal(ab.comparisons, 3)
  assert.equal(ab.pValueAdjusted, 0.09375)
  assert.equal(ab.evidenceAdjusted, 'insufficient')
  const ac = report.pairs.find(pair => pair.a === 'A' && pair.b === 'C')
  assert.equal(ac.evidence, 'tied')
  assert.equal(ac.pValue, 1)
  assert.deepEqual(ac.ci95, [0, 0])
})

test('bySegment groups by tags and untagged cases fall back to default', () => {
  const row = { cases: [
    { id: 'a', ok: true, tags: ['coding', 'repair'] },
    { id: 'b', ok: false, tags: ['coding'] },
    { id: 'c', ok: true },
  ] }
  const segments = Object.fromEntries(bySegment(row).map(segment => [segment.tag, segment]))
  assert.deepEqual(segments.coding, { tag: 'coding', passed: 1, total: 2, passRate: 0.5 })
  assert.deepEqual(segments.repair, { tag: 'repair', passed: 1, total: 1, passRate: 1 })
  assert.deepEqual(segments.default, { tag: 'default', passed: 1, total: 1, passRate: 1 })
})

test('segment drop gate compares only shared tags and flags drops over the limit', () => {
  const tagCases = okById => Object.entries(okById).map(([id, ok]) => ({ id, ok, tags: ['x'] }))
  const base = { cases: tagCases({ a: true, b: true, c: true, d: true }) }
  const next = { cases: tagCases({ a: true, b: true, c: false, d: false }) }
  // 4/4 -> 2/4 is a 0.5 pass-rate drop, above a 0.02 limit.
  const violations = segmentDropViolations(base, next, { maxSegmentDrop: 0.02 })
  assert.equal(violations.length, 1)
  assert.equal(violations[0].tag, 'x')
  assert.ok(Math.abs(violations[0].drop - 0.5) < 1e-9)
  // No budget configured -> no violations.
  assert.deepEqual(segmentDropViolations(base, next, {}), [])
  // Within tolerance -> no violations.
  const slight = { cases: tagCases({ a: true, b: true, c: true, d: false }) }
  assert.deepEqual(segmentDropViolations(base, slight, { maxSegmentDrop: 0.5 }), [])
  // A tag present on only one side is skipped, not treated as a regression.
  const baseOnly = { cases: [{ id: 'a', ok: true, tags: ['x'] }, { id: 'b', ok: true, tags: ['x'] }, { id: 'z', ok: true, tags: ['only-base'] }] }
  const nextOnly = { cases: [{ id: 'a', ok: true, tags: ['x'] }, { id: 'b', ok: true, tags: ['x'] }, { id: 'w', ok: true, tags: ['only-next'] }] }
  assert.deepEqual(segmentDropViolations(baseOnly, nextOnly, { maxSegmentDrop: 0.02 }), [])
})

test('failure clusters bucket signals into actionable groups', () => {
  const clusters = failureClusters({ 'test-assertion': 3, 'tool-error': 2, 'timeout-agent': 1, auth: 1, config: 1, weird: 1 })
  assert.deepEqual(clusters, { checks: 3, tool: 2, timeout: 1, config: 1, infra: 1, other: 1 })
  assert.deepEqual(failureClusters({}), { checks: 0, tool: 0, timeout: 0, config: 0, infra: 0, other: 0 })
})

test('pareto dominance marks only strictly-better alternatives', () => {
  const entries = [
    { model: 'A', passRate: 0.8, tokens: 1000, ms: 5000 },
    { model: 'B', passRate: 0.8, tokens: 800, ms: 4000 },
    { model: 'C', passRate: 0.6, tokens: 400, ms: 3000 },
    { model: 'D', passRate: 0.5, tokens: 500, ms: 3000 },
  ]
  assert.equal(isDominated(entries[0], entries), true)   // B dominates A
  assert.equal(isDominated(entries[1], entries), false)  // B on the frontier
  assert.equal(isDominated(entries[2], entries), false)  // C is the cheapest, never dominated
  assert.equal(isDominated(entries[3], entries), true)   // C dominates D
})

test('iqr outliers flag anomalous trials beyond 1.5x IQR', () => {
  assert.deepEqual(iqrOutliers([10, 11, 12, 13, 100]), [{ index: 4, value: 100 }])
  assert.deepEqual(iqrOutliers([10, 11, 12, 13]), [])
  assert.deepEqual(iqrOutliers([]), [])
})
