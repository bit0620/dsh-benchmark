import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Script } from 'node:vm'
import { dashboardData, renderDashboard } from '../src/dashboard.mjs'
import { enrich } from '../src/analysis.mjs'
import { inspectSuite } from '../scripts/validate-suite.mjs'
import { packs } from '../src/suites.mjs'

function sample() {
  const keys = { runId: '20261129121212001', suiteSha256: 'a'.repeat(64), inputsSha256: 'b'.repeat(64) }
  const report = {
    ...keys, benchmark: 'dsh-benchmark', repeat: 2,
    rows: [{
      model: 'Example', total: 2, passed: 1, tokens: 200, cost: 0, durationMs: 4567,
      cases: [
        { id: 'fix-broken-tests', ok: true, samples: 2, passedSamples: 2, tokens: 150 },
        { id: 'bug-inbox-schema', ok: false, samples: 2, passedSamples: 1, failures: { 'test-assertion': 1 } },
      ],
    }],
  }
  const attempts = (...statuses) => statuses.map((status, i) => ({ attempt: i + 1, status }))
  const review = {
    ...keys, probeSha256: 'c'.repeat(64),
    rows: [{
      model: 'Example', total: 2, covered: 2, tested: 2, publicPassed: 1, passed: 0,
      failed: ['fix-broken-tests'], unresolved: [],
      cases: [
        { id: 'fix-broken-tests', publicPassed: true, passed: false, attempts: attempts('pass', 'assertion') },
        { id: 'bug-inbox-schema', publicPassed: false, passed: false, attempts: attempts('public-failure', 'pass') },
      ],
    }],
  }
  return { report, review }
}

test('dashboard distinguishes public scores, reviewed scores, partial attempts and unresolved results', () => {
  const { report, review } = sample()
  const plain = dashboardData(report)
  assert.equal(plain.withReview, false)
  assert.equal(plain.rows[0].unstable, 1)
  assert.equal(plain.rows[0].cost, 0)
  assert.equal(plain.rows[0].cases[1].reason, '测试断言失败')
  const [row] = dashboardData(report, review).rows
  assert.deepEqual([row.passed, row.reviewed, row.tested], [1, 0, 2])
  assert.deepEqual(row.cases.map(c => c.group), ['基础编程', '历史缺陷'])
  assert.deepEqual(row.cases.map(c => c.review), ['未通过', '部分送检'])
  const pending = review.rows[0]
  pending.cases[0].attempts[1].status = 'timeout'
  pending.passed = null
  pending.unresolved = ['fix-broken-tests']
  pending.failed = []
  const [open] = dashboardData(report, review).rows
  assert.deepEqual([open.pending, open.reviewed, open.cases[0].review], [1, null, '待复核'])
})

test('dashboard identifies historical rechecks and binds new reviews to submitted files', () => {
  const { report, review } = sample()
  assert.equal(dashboardData(report, review).rows[0].verified, false)
  const hash = 'd'.repeat(64)
  review.rows[0].submissionHashesVerified = true
  assert.throws(() => dashboardData(report, review), /does not match/)
  report.rows[0].submissionSha256 = { 'fix-broken-tests': [hash, hash], 'bug-inbox-schema': [null, hash] }
  for (const item of review.rows[0].cases) {
    for (const a of item.attempts) if (a.status !== 'public-failure') a.sourceSha256 = hash
  }
  assert.equal(dashboardData(report, review).rows[0].verified, true)
  review.rows[0].cases[1].attempts[1].sourceSha256 = 'e'.repeat(64)
  assert.throws(() => dashboardData(report, review), /does not match/)
})

test('dashboard rejects mismatched review identity, cases, attempts and totals', () => {
  const { report, review } = sample()
  for (const change of [
    r => { r.runId = 'wrong' }, r => { r.suiteSha256 = 'wrong' }, r => { r.inputsSha256 = 'wrong' },
    r => { r.rows[0].model = 'wrong' }, r => { r.rows[0].cases[0].id = 'bug-inbox-schema' },
    r => { r.rows[0].cases[1].attempts.pop() }, r => { r.rows[0].passed = 1 },
    r => { r.rows[0].cases[1].attempts[0].status = 'pass' },
  ]) {
    const bad = structuredClone(review)
    change(bad)
    assert.throws(() => dashboardData(report, bad), /does not match/)
  }
})

test('all six built-in packs require a matching review even on the original 15 tasks', () => {
  const { report, review } = sample()
  const cases = packs.flatMap(name => inspectSuite(name).cases.map(({ id }) => ({ id, ok: true })))
  report.repeat = 1
  Object.assign(report.rows[0], { cases, total: cases.length, passed: cases.length })
  const checked = review.rows[0]
  Object.assign(checked, {
    total: 50, publicPassed: 50, passed: 50, covered: 50, tested: 50, failed: [],
    cases: cases.map(({ id }) => ({
      id, publicPassed: true, passed: true, attempts: [{ attempt: 1, status: 'pass' }],
    })),
  })
  const [row] = dashboardData(report, review).rows
  assert.equal(row.reviewed, 50)
  assert.equal(new Set(row.cases.map(c => c.group)).size, 6)
  checked.cases.shift()
  checked.covered--
  checked.tested--
  assert.throws(() => dashboardData(report, review), /does not match/)
})

test('timeout diagnostics explain the public failure but never count it as a pass', () => {
  const { report, review } = sample()
  report.rows[0].cases[1].timeouts = 1
  const failed = review.rows[0].cases[1].attempts[0]
  failed.diagnostic = { public: { status: 'pass' }, private: { status: 'pass' } }
  const [row] = dashboardData(report, review).rows
  assert.equal(row.cases[1].ok, false)
  assert.match(row.cases[1].reason, /补测通过/)
  report.rows[0].cases[1].timeouts = 0
  assert.throws(() => dashboardData(report, review), /does not match/)
})

test('dashboard excludes infrastructure failures, input drift and incomplete rows', () => {
  const { report } = sample()
  report.rows.push({ model: 'Bad', error: 'runner-error' })
  report.rows[0].cases[1].failures = { 'rate-limit': 1 }
  let data = dashboardData(report)
  assert.deepEqual(data.rows.map(r => r.excluded), ['服务限流', '评测器异常'])
  assert.ok(data.rows.every(r => !r.cases.length && r.passed == null))
  report.rows[0].cases[1].failures = {}
  report.repeat = 3
  assert.equal(dashboardData(report).rows[0].excluded, '重复次数不完整')
  report.environment = { suiteChangedDuringRun: true }
  data = dashboardData(report)
  assert.ok(data.rows.every(r => r.excluded.includes('发生变化')))
})

test('dashboard carries pairwise CI and marks dominated configurations', () => {
  const cases = ok => Array.from({ length: 10 }, (_, i) => ({ id: 'c' + i, ok: i < 8, samples: 1, passedSamples: i < 8 ? 1 : 0 }))
  const report = enrich({
    benchmark: 'dsh-benchmark', runId: '20261129121212001', repeat: 1,
    rows: [
      { model: 'A', total: 10, passed: 8, tokens: 1000, durationMs: 5000, cases: cases(true) },
      { model: 'B', total: 10, passed: 8, tokens: 800, durationMs: 4000, cases: cases(true) },
    ],
  })
  const data = dashboardData(report)
  const [rowA, rowB] = data.rows
  // Equal pass rate but B is cheaper and faster -> B dominates A.
  assert.equal(rowA.dominated, true)
  assert.equal(rowB.dominated, false)
  // A pairwise comparison carries a CI and evidence label.
  const withCmp = data.rows.find(row => row.comparison)
  assert.ok(withCmp, 'expected a comparison against the reference')
  assert.equal(withCmp.comparison.reference, 'A')
  assert.ok(Array.isArray(withCmp.comparison.ci))
  assert.equal(withCmp.comparison.ci.length, 2)
})

test('portable report drops secrets, raw fields and injected markup and signs its inline script', () => {
  const { report, review } = sample()
  const evil = '</script><img src=x onerror="alert(1)">SECRET_TEXT'
  const [raw] = report.rows
  report.environment = { secrets: evil }
  Object.assign(raw, { profile: evil, report: evil, model: evil, envKeys: [evil], cost: evil })
  Object.assign(raw.cases[1], { prompt: evil, failures: { [evil]: 1 }, rawMessages: [evil] })
  review.rows[0].model = evil
  review.rows[0].cases[0].attempts[0].sourceSha256 = evil
  const html = renderDashboard(report, review)
  assert.doesNotMatch(html, /SECRET_TEXT|innerHTML|onerror|https?:\/\//)
  assert.equal(html.match(/<script>/g).length, 1)
  const [, script] = html.match(/<script>([\s\S]+)<\/script>/)
  assert.doesNotThrow(() => new Script(script))
  const fingerprint = createHash('sha256').update(script).digest('base64')
  assert.ok(html.includes("default-src 'none'"))
  assert.ok(html.includes("script-src 'sha256-" + fingerprint + "'"))
})

test('CLI writes next to the summary, supports optional review and preserves the last valid output', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'bench-dashboard-'))
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }))
  const { report, review } = sample()
  const cli = fileURLToPath(new URL('../scripts/dashboard.mjs', import.meta.url))
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8', windowsHide: true })
  const file = join(dir, 'results.json')
  const out = join(dir, 'dashboard.html')
  await writeFile(file, JSON.stringify(report))
  await writeFile(join(dir, 'holdout.json'), JSON.stringify(review))
  assert.equal(run('results.json').status, 0)
  assert.equal(await readFile(out, 'utf8'), renderDashboard(report))
  assert.equal(run('results.json', 'holdout.json').status, 0)
  await writeFile(join(dir, 'holdout.json'), '{"private":BAD_DATA}')
  const invalid = run('results.json', 'holdout.json')
  assert.equal(invalid.status, 1)
  assert.doesNotMatch(invalid.stderr, /BAD_DATA/)
  assert.equal(await readFile(out, 'utf8'), renderDashboard(report, review))
  assert.equal(await readFile(file, 'utf8'), JSON.stringify(report))
  assert.deepEqual((await readdir(dir)).sort(), ['dashboard.html', 'holdout.json', 'results.json'])
})
