import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkSubmission, loadProbes, reviewRun, submissionDigests } from '../src/holdout.mjs'
import { planSuite } from '../src/suites.mjs'
import { caseRows, enrich } from '../src/analysis.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const id = 'bug-ray-batcher'
const probe = [
  "import test from 'node:test'",
  "import assert from 'node:assert/strict'",
  "import { result } from '../src/index.js'",
  "test('independent sample', () => assert.equal(result, 7))",
].join('\n')

async function directory(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'holdout-check-'))
  t.after(() => fs.rm(dir, { force: true, recursive: true, maxRetries: 3 }))
  return dir
}

test('review requires a complete test run and does not expose the caller environment', async () => {
  const run = src => checkSubmission({ 'src/index.js': src }, probe)
  assert.equal((await run('export const result = 7')).status, 'pass')
  assert.equal((await run('export const result = 8')).status, 'assertion')
  process.env.BENCHMARK_TEST_ONLY = 'never-copy'
  try {
    assert.equal((await run('export const result = process.env.BENCHMARK_TEST_ONLY ? 0 : 7')).status, 'pass')
  } finally {
    delete process.env.BENCHMARK_TEST_ONLY
  }
  assert.equal((await run('process.exit(0); export const result = 7')).status, 'incomplete')
  assert.equal((await run('export const result = !!!')).status, 'incomplete')
  assert.equal((await checkSubmission({}, probe.replace('test(', 'test.skip(')
    .replace("import { result } from '../src/index.js'", 'const result = 7'))).status, 'incomplete')
  await assert.rejects(checkSubmission({ '../escape': '' }, probe), /unexpected/)
})

test('post-run checks stay outside the work directory, never promote public failures and refuse drift', async t => {
  const dir = await directory(t)
  const publicFile = path.join(dir, 'results.json')
  const runId = '20261229120000000'
  const folder = path.join(dir, 'runs', runId, 'sample')
  const work = path.join(folder, 'cases', '01-' + id, 'attempt-1', 'work')
  await fs.mkdir(path.join(work, 'src'), { recursive: true })
  await fs.writeFile(path.join(work, 'src/index.js'), 'export const result = 3')
  await assert.rejects(loadProbes(dir, [{ id }]), /ENOENT/)
  await fs.writeFile(path.join(dir, id + '.test.mjs'), probe)
  const plan = await planSuite('all', root, id)
  const setup = async (ok, patch = {}) => {
    const raw = { runId: 'native', gate: { ok }, summary: { usage: { totalTokens: 2 } },
      cases: [{ id, ok, attempts: [{ attempt: 1, ok, usage: { totalTokens: 2 }, ...patch }] }] }
    await fs.writeFile(path.join(folder, 'results.json'), JSON.stringify(raw))
    const report = enrich({ benchmark: 'dsh-benchmark', runId, repeat: 1, suite: 'all',
      suiteSha256: plan.hash, inputsSha256: plan.inputsHash, caseIds: id, rows: [
        { runId: 'native', model: 'sample', total: 1, passed: Number(ok), tokens: 2, ok, cases: caseRows(raw) },
      ] })
    report.rows[0].submissionSha256 = await submissionDigests(folder, raw)
    report.rows.push({ model: 'unavailable', error: 'runner-error', ok: false })
    await fs.writeFile(publicFile, JSON.stringify(report))
    return report
  }
  const publicData = await setup(true)
  const review = await reviewRun(publicFile, dir)
  assert.equal(review.rows[1].excluded, true)
  let [row] = review.rows
  assert.equal(row.submissionHashesVerified, true)
  assert.equal(row.passed, 0)
  assert.deepEqual(row.failed, [id])
  assert.deepEqual(await fs.readdir(work), ['src'])
  assert.equal(await fs.readFile(publicFile, 'utf8'), JSON.stringify(publicData))
  await fs.writeFile(path.join(work, 'src/index.js'), 'export const result = 7')
  await assert.rejects(reviewRun(publicFile, dir), /submission changed/)
  const rejected = await setup(false)
  ;[row] = (await reviewRun(publicFile, dir)).rows
  assert.deepEqual([row.tested, row.passed], [0, 0])
  await fs.writeFile(publicFile, JSON.stringify({ ...rejected, inputsSha256: 'wrong' }))
  await assert.rejects(reviewRun(publicFile, dir), /hashes changed/)
  await fs.writeFile(publicFile, JSON.stringify(publicData))
  await assert.rejects(reviewRun(publicFile, dir), /inconsistent/)
  const solution = await fs.readFile(path.join(root, 'test/solutions', id + '.js'), 'utf8')
  await fs.writeFile(path.join(work, 'src/index.js'), solution + '\nexport const result = 7\n')
  await setup(false, { timedOut: true, timeoutStage: 'agent' })
  const normal = await reviewRun(publicFile, dir)
  assert.equal(normal.rows[0].cases[0].attempts[0].diagnostic, undefined)
  const [late] = (await reviewRun(publicFile, dir, { diagnoseTimeouts: true })).rows
  assert.deepEqual([late.publicPassed, late.tested, late.passed], [0, 0, 0])
  const attempt = late.cases[0].attempts[0]
  assert.equal(attempt.status, 'public-failure')
  assert.equal(attempt.diagnostic.public.status, 'pass')
  assert.equal(attempt.diagnostic.private.status, 'pass')
})
