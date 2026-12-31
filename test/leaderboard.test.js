import test from 'node:test'
import assert from 'node:assert/strict'
import { renderLeaderboard } from '../src/runner.mjs'

test('leaderboard marks the cost-quality frontier and cost per passed task', () => {
  const report = {
    runId: '20261129121212001', suite: 'suite.yml', suiteSha256: 'a'.repeat(64),
    repeat: 1, caseIds: null, finishedAt: '2026-11-29T12:12:12Z', environment: {},
    rows: [
      { model: 'A', ok: true, passRate: 0.8, passed: 8, total: 10, tokens: 1000, durationMs: 5000, cost: 1.0 },
      { model: 'B', ok: true, passRate: 0.8, passed: 8, total: 10, tokens: 800, durationMs: 4000, cost: 0.8 },
    ],
  }
  const md = renderLeaderboard(report)
  assert.match(md, /Cost\/passed/)
  assert.match(md, /Pareto/)
  assert.match(md, /被支配/)
  assert.match(md, /前沿/)
  assert.match(md, /0\.1000/) // A: $1.00 / 8 passed
})
