import assert from 'node:assert/strict'
import test from 'node:test'
import { caseRows, classify, comparisons, enrich, summarizeRow, wilson95 } from '../src/analysis.mjs'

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
  assert.deepEqual(report.pairs, [{ a: 'A', b: 'B', aOnly: 0, bOnly: 1, tied: 1, delta: -0.5 }])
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
