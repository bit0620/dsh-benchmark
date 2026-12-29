// Run private checks *after* the public run. Never inject tests into live model workspaces.
// Only use locally trusted candidate code. Node permissions are not an OS sandbox.
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { planSuite, packs } from './suites.mjs'
import { outputs } from './submissions.mjs'
import { caseRows, summarizeRow } from './analysis.mjs'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const execute = promisify(execFile)
const hash = source => createHash('sha256').update(source).digest('hex')
const readJSON = async file => JSON.parse(await fs.readFile(file, 'utf8'))
const diagnosable = (id, attempt) => /^(bug|data|tool)-/.test(id) &&
  attempt.timedOut && attempt.timeoutStage === 'agent'
function pathsFor(id) {
  if (Object.hasOwn(outputs, id)) return outputs[id]
  if (/^(bug|data|tool)-[a-z0-9-]+$/.test(id)) return ['src/index.js']
  throw new Error('unsupported holdout task ' + id)
}

async function plainFile(base, relative, maxBytes = 2_000_000) {
  const file = path.resolve(base, relative)
  const stat = await fs.lstat(file)
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > maxBytes ||
      await fs.realpath(file) !== path.resolve(await fs.realpath(base), relative)) {
    throw new Error('expected a regular, unlinked file inside ' + base)
  }
  return fs.readFile(file, 'utf8')
}

async function readSubmission(dir, id, index, attempt) {
  const files = {}
  const folder = String(index + 1).padStart(2, '0') + '-' + id
  for (const file of pathsFor(id)) {
    files[file] = await plainFile(dir, path.join('cases', folder, 'attempt-' + attempt, 'work', file))
  }
  return { files, sha256: hash(JSON.stringify(files)) }
}

// Capture the contents as soon as the native engine returns. No source is copied into a summary.
export async function submissionDigests(dir, raw) {
  const entries = []
  for (const [index, item] of raw.cases.entries()) {
    const attempts = []
    for (const [i, attempt] of (item.attempts ?? []).entries()) {
      if (!attempt.ok && !diagnosable(item.id, attempt)) {
        attempts.push(null)
        continue
      }
      try {
        const submission = await readSubmission(dir, item.id, index, i + 1)
        attempts.push(submission.sha256)
      } catch (error) {
        // A timed-out agent may leave no files. Preserve the timeout as-is.
        if (attempt.ok) throw error
        attempts.push(null)
      }
    }
    entries.push([item.id, attempts])
  }
  return Object.fromEntries(entries)
}

// A zero exit code alone is insufficient: a premature process.exit or skipped test cannot pass.
export async function checkSubmission(files, probe, timeout = 12000) {
  const dir = await fs.mkdtemp(path.join(tmpdir(), 'dsh-review-'))
  try {
    await fs.mkdir(path.join(dir, 'scratch'))
    await fs.mkdir(path.join(dir, 'test'))
    await fs.writeFile(path.join(dir, 'package.json'), '{"type":"module"}')
    for (const [file, text] of Object.entries(files)) {
      if (!/^(?:src|dsh-(?:hello|wordcount)-plugin)\/[a-z0-9][a-z0-9.-]*$|^report\.json$/.test(file)) {
        throw new Error('unexpected submission path')
      }
      await fs.mkdir(path.dirname(path.join(dir, file)), { recursive: true })
      await fs.writeFile(path.join(dir, file), text)
    }
    await fs.writeFile(path.join(dir, 'test/__holdout.test.mjs'), probe)
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
      /^(systemroot|windir|temp|tmp|lang|tz)$/i.test(k)))
    const permission = process.allowedNodeEnvironmentFlags.has('--permission') ? '--permission' : '--experimental-permission'
    let stdout
    let exit = 0
    try {
      ;({ stdout } = await execute(process.execPath, [
        permission, '--allow-fs-read=' + await fs.realpath(dir),
        '--allow-fs-write=' + await fs.realpath(path.join(dir, 'scratch')),
        '--test-reporter=tap', 'test/__holdout.test.mjs',
      ], { cwd: dir, env, windowsHide: true, timeout, killSignal: 'SIGKILL', maxBuffer: 512 * 1024 }))
    } catch (err) {
      if (err.killed) return { status: 'timeout' }
      if (typeof err.code !== 'number') throw err
      exit = err.code
      stdout = err.stdout ?? ''
    }
    const metric = key => {
      const rows = [...stdout.matchAll(new RegExp('^# ' + key + ' (\\d+)\\s*$', 'gm'))]
      return rows.length === 1 ? Number(rows[0][1]) : NaN
    }
    const tests = metric('tests')
    if (!(tests > 0) || metric('skipped') !== 0 || metric('todo') !== 0 || metric('cancelled') !== 0 ||
        metric('pass') + metric('fail') !== tests) return { status: 'incomplete' }
    if (exit === 0 && metric('pass') === tests) return { status: 'pass', tests }
    const assertions = stdout.match(/^\s+code: ['"]?ERR_ASSERTION['"]?\s*$/gm)?.length ?? 0
    return { status: exit === 1 && metric('fail') > 0 && assertions === metric('fail')
      ? 'assertion' : 'incomplete', tests }
  } finally {
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 3 })
  }
}

export async function loadProbes(dir, selected) {
  const items = new Map()
  for (const { id } of selected) {
    pathsFor(id)
    const source = await plainFile(dir, id + '.test.mjs')
    items.set(id, source)
  }
  if (!items.size) throw new Error('no tasks selected')
  const sha256 = hash(JSON.stringify([...items].map(([id, content]) => [id, hash(content)])))
  return { items, sha256 }
}

export async function verifyProbes(dir, filter) {
  const { selected } = await planSuite('all', ROOT, filter)
  const { items, sha256 } = await loadProbes(dir, selected)
  let tests = 0
  for (const { id, fixture } of selected) {
    const probe = items.get(id)
    const original = {}, answer = {}
    for (const file of pathsFor(id)) {
      if (fixture) {
        try {
          original[file] = await plainFile(fixture, file)
        } catch (error) {
          if (error.code !== 'ENOENT' || !['plugin-tool-wordcount', 'extract-log-report'].includes(id)) throw error
        }
      }
      const source = Object.hasOwn(outputs, id)
        ? 'test/legacy-answers/' + id + '/' + path.basename(file) + '.txt'
        : 'test/solutions/' + id + '.js'
      answer[file] = await plainFile(ROOT, source)
    }
    const [bad, good] = await Promise.all([checkSubmission(original, probe), checkSubmission(answer, probe)])
    if (bad.status !== 'assertion' || good.status !== 'pass' || bad.tests !== good.tests) {
      throw new Error(id + ': expected assertion/pass with matching test counts, got ' + JSON.stringify([bad, good]))
    }
    tests += good.tests
  }
  return { cases: items.size, tests, sha256 }
}

async function locateRuns(root, report) {
  const byId = new Map()
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const dir = path.join(root, entry.name)
    const json = await plainFile(dir, 'results.json', 128 * 1024 * 1024).catch(e => {
      if (e.code !== 'ENOENT') throw e
    })
    if (!json) continue
    const raw = JSON.parse(json)
    if (!raw.runId || byId.has(raw.runId)) throw new Error('missing or duplicate model run ID')
    byId.set(raw.runId, { dir, raw })
  }
  const rows = []
  for (const row of report.rows) {
    if (row.error || row.analysis?.complete === false || !summarizeRow(row, report.repeat).complete) {
      rows.push({ row, excluded: true })
      continue
    }
    const { raw, dir } = byId.get(row.runId) ?? {}
    if (!raw || raw.gate?.ok !== row.ok ||
        raw.summary?.usage?.totalTokens !== row.tokens || raw.cases?.length !== row.total ||
        row.cases?.length !== row.total || row.cases.filter(c => c.ok).length !== row.passed ||
        !summarizeRow({ ...row, cases: caseRows(raw) }, report.repeat).complete ||
        raw.cases.some((c, i) => c.id !== row.cases[i].id || c.ok !== row.cases[i].ok ||
          c.skipped || c.error || c.attempts.length !== report.repeat ||
          (row.cases[i].passedSamples != null && row.cases[i].passedSamples !== c.attempts.filter(a => a.ok).length) ||
          c.attempts.some((a, j) => a.attempt !== j + 1 || a.skipped || a.retry || a.aborted) ||
          c.attempts.every(a => a.ok === true) !== c.ok)) {
      throw new Error('incomplete or inconsistent raw run for ' + row.model)
    }
    rows.push({ dir, raw, row })
  }
  return rows
}

export async function reviewRun(file, probesDir, { rawDir, diagnoseTimeouts = false } = {}) {
  const report = await readJSON(file)
  if (report.benchmark !== 'dsh-benchmark' || !/^\d{14,17}$/.test(report.runId) ||
      !report.rows?.length || !Number.isSafeInteger(report.repeat) || report.repeat < 1 ||
      report.environment?.suiteChangedDuringRun || report.environment?.dshRegressChanged) {
    throw new Error('expected a stable benchmark summary')
  }
  const name = path.basename(report.suite)
  if (name !== 'all' && !packs.includes(name)) throw new Error('only built-in suites can be reviewed')
  const plan = await planSuite(name === 'all' ? name : path.join(ROOT, name), ROOT, report.caseIds)
  if (report.suiteSha256 !== plan.hash || report.inputsSha256 !== plan.inputsHash) {
    throw new Error('suite or input hashes changed; use the original checkout')
  }
  const { items, sha256 } = await loadProbes(probesDir, plan.selected)
  const dir = path.dirname(path.resolve(file))
  const nested = path.join(dir, 'runs', report.runId)
  const root = rawDir ?? (await fs.stat(nested).catch(() => null) ? nested : path.join(dir, '..', 'runs', report.runId))
  const rows = []
  for (const { dir: rawRoot, raw, row, excluded } of await locateRuns(root, report)) {
    if (excluded) {
      rows.push({ model: row.model, excluded: true })
      continue
    }
    if (raw.cases.length !== plan.selected.length || raw.cases.some((c, i) => c.id !== plan.selected[i].id)) {
      throw new Error('case selection or order changed')
    }
    const cases = []
    for (const [i, item] of raw.cases.entries()) {
      const probe = items.get(item.id)
      const attempts = []
      for (const a of item.attempts) {
        // An optional post-deadline diagnostic never changes a public failure.
        const diagnose = diagnoseTimeouts && diagnosable(item.id, a)
        if (!a.ok && !diagnose) {
          attempts.push({ attempt: a.attempt, status: 'public-failure' })
          continue
        }
        const submission = await readSubmission(rawRoot, item.id, i, a.attempt).catch(error => {
          if (!diagnose) throw error
          return null
        })
        if (!submission) {
          attempts.push({ attempt: a.attempt, status: 'public-failure', diagnostic: { unavailable: true } })
          continue
        }
        if (row.submissionSha256 !== undefined && row.submissionSha256?.[item.id]?.[a.attempt - 1] !== submission.sha256) {
          throw new Error('submission changed after evaluation: ' + item.id)
        }
        if (diagnose) {
          const visible = await plainFile(plan.selected[i].fixture, 'test/index.test.js')
          const diagnostic = {
            public: await checkSubmission(submission.files, visible),
            private: await checkSubmission(submission.files, probe),
          }
          attempts.push({ attempt: a.attempt, status: 'public-failure', sourceSha256: submission.sha256, diagnostic })
          continue
        }
        const check = await checkSubmission(submission.files, probe)
        attempts.push({ attempt: a.attempt, sourceSha256: submission.sha256, ...check })
      }
      cases.push({ id: item.id, publicPassed: item.ok, passed: attempts.every(a => a.status === 'pass'), attempts })
    }
    const unresolved = cases.filter(c => c.attempts.some(a => !['pass','assertion','public-failure'].includes(a.status))).map(c => c.id)
    const failed = cases.filter(c => c.publicPassed && c.attempts.some(a => a.status === 'assertion')).map(c => c.id)
    rows.push({
      model: row.model, publicPassed: row.passed, total: row.total, covered: cases.length,
      submissionHashesVerified: row.submissionSha256 !== undefined,
      tested: cases.filter(c => c.attempts.some(a => a.status !== 'public-failure')).length,
      passed: unresolved.length ? null : row.passed - failed.length,
      failed, unresolved, cases,
    })
  }
  return { runId: report.runId, suiteSha256: plan.hash, inputsSha256: plan.inputsHash, probeSha256: sha256, rows }
}
