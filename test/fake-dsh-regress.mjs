#!/usr/bin/env node
// A stand-in for `dsh-regress` used by test/runner.test.js. It answers
// `--version` and `run ... --json`, writing the files the runner reads.
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)

if (args.includes('--version')) {
  process.stdout.write('0.1.12\n')
  process.exit(0)
}

const outIndex = args.indexOf('--out')
const outDir = outIndex >= 0 ? args[outIndex + 1] : process.cwd()
fs.mkdirSync(outDir, { recursive: true })

const failCase = process.env.FAKE_REGRESS_FAIL === '1'
const runId = 'fake-' + path.basename(outDir)
const resultsPath = path.join(outDir, 'results.json')
const reportPath = path.join(outDir, 'report.html')

fs.writeFileSync(reportPath, '<html></html>\n')
fs.writeFileSync(
  resultsPath,
  `${JSON.stringify({
    runId,
    summary: { usage: { totalTokens: 300 } },
    gate: { ok: !failCase },
    cases: [
      {
        id: 'hello',
        ok: !failCase,
        passRate: failCase ? 0 : 1,
        attempts: [{ ok: !failCase, checks: [{ type: 'command', ok: !failCase }], durationMs: 1200, usage: { totalTokens: 300 }, timedOut: false }],
      },
    ],
  }, null, 2)}\n`,
)

process.stdout.write(`${JSON.stringify({
  runId,
  gate: { ok: !failCase, reasons: failCase ? ['hello failed'] : [] },
  summary: {
    total: 1,
    passed: failCase ? 0 : 1,
    failed: failCase ? 1 : 0,
    passRate: failCase ? 0 : 1,
    timeouts: 0,
    usage: { totalTokens: 300 },
    estimatedCostUsd: 0.0123,
    failedCases: failCase ? ['hello'] : [],
    flakyCases: [],
  },
  durationMs: 1500,
  paths: { results: resultsPath, reportHtml: reportPath },
})}\n`)
