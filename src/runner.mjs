// The benchmark runner, usable both from the CLI (run.mjs) and from the DSH
// plugin entry (index.js). It never writes to stdout or exits the process:
// callers pass a `log` callback and get a result object back.
import { createHash } from 'node:crypto'
import { spawn } from 'cross-spawn'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const PACKAGE_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

export async function readPackageVersion() {
  const text = await fs.readFile(path.join(PACKAGE_ROOT, 'package.json'), 'utf8')
  return JSON.parse(text).version
}

/** Resolve a suite file: the working directory first, then the package. */
export function resolveSuite(input, cwd = process.cwd()) {
  const name = input ?? 'suite.yml'
  const fromWorkDir = path.resolve(cwd, name)
  if (existsSync(fromWorkDir)) return fromWorkDir
  const fromPackage = path.resolve(PACKAGE_ROOT, name)
  if (existsSync(fromPackage)) return fromPackage
  throw new Error(`suite not found: tried ${fromWorkDir} and ${fromPackage}`)
}

/** Resolve the model matrix; an explicit path must exist. */
export function resolveModels(input, cwd = process.cwd()) {
  if (input !== undefined) {
    const fromWorkDir = path.resolve(cwd, input)
    if (existsSync(fromWorkDir)) return fromWorkDir
    const fromPackage = path.resolve(PACKAGE_ROOT, input)
    if (existsSync(fromPackage)) return fromPackage
    throw new Error(`models file not found: tried ${fromWorkDir} and ${fromPackage}`)
  }
  const local = path.join(cwd, 'models.json')
  return existsSync(local) ? local : path.join(PACKAGE_ROOT, 'models.example.json')
}

/**
 * Run one benchmark pass.
 *
 * @param {object} input
 * @param {string} [input.cwd]         Working directory; `results/` lands here.
 * @param {string} [input.suite]       Suite file name or path.
 * @param {string} [input.models]      Model matrix path.
 * @param {number} [input.repeat]      Repeat every case N times.
 * @param {string} [input.caseIds]     Comma-separated case ids.
 * @param {number} [input.timeout]     Per-model outer timeout, minutes.
 * @param {boolean} [input.dryRun]     Validate inputs without running models.
 * @param {string} [input.outDir]      Override the results directory.
 * @param {object} [input.env]         Environment for the spawned processes.
 * @param {AbortSignal} [input.signal] Cancels the running child.
 * @param {(line: string) => void} [input.log]
 */
export async function runBenchmark(input = {}) {
  const {
    cwd = process.cwd(),
    suite: suiteInput,
    models: modelsInput,
    repeat,
    caseIds,
    timeout = 45,
    dryRun = false,
    outDir,
    env = process.env,
    signal,
    log = () => {},
  } = input

  const packageVersion = await readPackageVersion()
  const suite = resolveSuite(suiteInput, cwd)
  const modelsFile = resolveModels(modelsInput, cwd)

  if (dryRun) {
    await fs.access(suite)
    const models = await loadModels(modelsFile)
    const suiteSha256 = await suiteDigest(suite)
    const notes = []
    if (modelsFile === path.join(PACKAGE_ROOT, 'models.example.json')) {
      notes.push(
        `note: using bundled models.example.json; copy it to ${path.join(cwd, 'models.json')} and edit the profiles`,
      )
    }
    return {
      dryRun: true,
      suite,
      modelsFile,
      models,
      suiteSha256,
      caseIds: caseIds ?? null,
      notes,
      packageVersion,
    }
  }

  if (modelsFile === path.join(PACKAGE_ROOT, 'models.example.json')) {
    throw new Error(
      `no models.json found in ${cwd}; copy ${modelsFile} to ` +
      `${path.join(cwd, 'models.json')} and edit the profiles, or pass --models <file>`,
    )
  }

  const models = await loadModels(modelsFile)
  const environment = await captureEnvironment(env)
  const suiteHash = await suiteDigest(suite)
  const startedAt = new Date()
  const runId = startedAt.toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const summaryDir = outDir ? path.resolve(cwd, outDir) : path.join(cwd, 'results', runId)
  const rawDir = outDir
    ? path.join(summaryDir, 'runs', runId)
    : path.join(cwd, 'results', 'runs', runId)
  await fs.mkdir(summaryDir, { recursive: true })
  await fs.mkdir(rawDir, { recursive: true })

  const rows = []
  for (const model of models) {
    if (signal?.aborted) throw new Error('benchmark run aborted')
    const slug = slugify(model.name)
    const modelOutDir = path.join(rawDir, slug)
    const dshRegress = await captureVersion(env.DSH_REGRESS_BIN ?? 'dsh-regress', env)
    log(`\n▶ ${model.name} (${model.profile ?? 'headless'})`)

    const cliArgs = [
      'run',
      suite,
      '--profile',
      model.profile ?? 'headless',
      '--json',
      '--quiet',
      '--out',
      modelOutDir,
      ...(caseIds ? ['--case', caseIds] : []),
      ...(repeat ? ['--repeat', String(repeat)] : []),
      ...(model.args ?? []),
    ]

    const result = await runProcess(
      env.DSH_REGRESS_BIN ?? 'dsh-regress',
      cliArgs,
      { ...env, ...(model.env ?? {}) },
      timeout * 60 * 1000,
      signal,
    )

    let summary = null
    if (result.exitCode === 0 || result.stdout.trim() !== '') {
      summary = parseJsonSummary(result.stdout)
    }
    if (!summary) {
      rows.push({
        model: model.name,
        profile: model.profile ?? 'headless',
        ok: false,
        error: `dsh-regress failed (exit ${result.exitCode ?? 'null'}): ${truncate(result.stderr, 600)}`,
      })
      log('  ✖ no result')
      continue
    }

    rows.push({
      model: model.name,
      profile: model.profile ?? 'headless',
      ok: summary.gate.ok,
      passRate: summary.summary.passRate,
      passed: summary.summary.passed,
      total: summary.summary.total,
      tokens: summary.summary.usage.totalTokens,
      timeouts: summary.summary.timeouts ?? 0,
      cost: summary.summary.estimatedCostUsd,
      durationMs: summary.durationMs,
      failedCases: summary.summary.failedCases,
      flakyCases: summary.summary.flakyCases ?? [],
      runId: summary.runId,
      report: path.relative(cwd, summary.paths.reportHtml),
      cases: await readCaseRows(summary.paths.results),
      dshRegress,
      envKeys: Object.keys(model.env ?? {}),
    })
    log(
      `  ${summary.gate.ok ? '✔' : '✖'} ${summary.summary.passed}/${summary.summary.total} ` +
      `(${(summary.summary.passRate * 100).toFixed(0)}%)`,
    )
  }

  const versions = new Set(rows.map(row => row.dshRegress).filter(value => value && value !== 'unknown'))
  if (versions.size > 1) environment.dshRegressChanged = true

  const suiteHashAfter = await suiteDigest(suite)
  if (suiteHashAfter !== suiteHash) environment.suiteChangedDuringRun = true

  const report = {
    benchmark: 'dsh-benchmark',
    version: packageVersion,
    runId,
    environment,
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    suite: path.relative(cwd, suite),
    suiteSha256: suiteHash,
    repeat: repeat ?? 1,
    caseIds: caseIds ?? null,
    rows,
  }
  const resultsPath = path.join(summaryDir, 'results.json')
  await fs.writeFile(resultsPath, `${JSON.stringify(report, null, 2)}\n`)
  const leaderboard = renderLeaderboard(report)
  const leaderboardPath = path.join(summaryDir, 'leaderboard.md')
  await fs.writeFile(leaderboardPath, leaderboard)
  log(`\n${leaderboard}\n`)
  log(`saved ${resultsPath}`)

  return { dryRun: false, report, resultsPath, leaderboardPath, summaryDir, rawDir, leaderboard }
}

export async function loadModels(modelsFile) {
  let text
  try {
    text = await fs.readFile(modelsFile, 'utf8')
  } catch (error) {
    throw new Error(`cannot read models file ${modelsFile}: ${error.message}`)
  }
  const models = JSON.parse(text)
  if (!Array.isArray(models) || models.length === 0) {
    throw new Error(`${modelsFile} must contain a non-empty JSON array`)
  }
  return models.map((model, index) => {
    if (!model || typeof model !== 'object' || typeof model.name !== 'string') {
      throw new Error(`${modelsFile}[${index}] needs a string name`)
    }
    return model
  })
}

async function captureEnvironment(env) {
  const [dsh, dshRegress] = await Promise.all([
    captureVersion(env.DSH_BIN ?? 'dsh', env),
    captureVersion(env.DSH_REGRESS_BIN ?? 'dsh-regress', env),
  ])
  return {
    node: process.version,
    platform: `${process.platform} ${os.release()}`,
    dsh,
    dshRegress,
  }
}

async function captureVersion(command, env) {
  const result = await runProcess(command, ['--version'], env, 30_000)
  return (result.stdout || result.stderr).trim() || 'unknown'
}

export function runProcess(command, args, env, timeoutMs, signal) {
  return new Promise(resolve => {
    let child
    try {
      child = spawn(command, args, {
        env,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      resolve({ exitCode: null, stdout: '', stderr: error.message })
      return
    }

    let stdout = ''
    let stderr = ''
    let settled = false
    const timer = setTimeout(() => killTree(child), timeoutMs)
    const onAbort = () => killTree(child)
    signal?.addEventListener('abort', onAbort, { once: true })

    child.stdout.on('data', chunk => {
      stdout += chunk.toString('utf8')
    })
    child.stderr.on('data', chunk => {
      stderr += chunk.toString('utf8')
    })
    child.on('error', error => finish(null, error.message))
    child.on('close', code => finish(code, ''))

    function finish(exitCode, error) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      resolve({ exitCode, stdout, stderr: stderr + (error ? `\n${error}` : '') })
    }

    function killTree(target) {
      if (!target || target.pid === undefined) return
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(target.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
      } else {
        try { target.kill('SIGKILL') } catch { /* already gone */ }
      }
    }
  })
}

function parseJsonSummary(stdout) {
  const trimmed = stdout.trim()
  if (trimmed === '') return null
  try {
    return JSON.parse(trimmed)
  } catch {
    const start = trimmed.indexOf('{')
    const end = trimmed.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1))
      } catch {
        return null
      }
    }
    return null
  }
}

export function renderLeaderboard(report) {
  const rows = [...report.rows].sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1
    if ((b.passRate ?? 0) !== (a.passRate ?? 0)) return (b.passRate ?? 0) - (a.passRate ?? 0)
    return (a.tokens ?? Number.MAX_SAFE_INTEGER) - (b.tokens ?? Number.MAX_SAFE_INTEGER)
  })
  const lines = [
    `# DSH Benchmark · ${report.runId}`,
    '',
    `Suite: \`${report.suite}\` · SHA-256 \`${report.suiteSha256 ?? 'unknown'}\` · repeat: ${report.repeat ?? 1}` +
    `${report.caseIds ? ` · cases: ${report.caseIds}` : ''} · generated ${report.finishedAt}`,
    '',
    '| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ]
  rows.forEach((row, index) => {
    if (!row.passRate && row.passRate !== 0) {
      lines.push(`| — | ${row.model} | error | — | — | — | — | — |`)
      return
    }
    lines.push(
      `| ${index + 1} | ${row.model} | ${row.ok ? 'pass' : 'fail'} | ${row.passed}/${row.total} (${(row.passRate * 100).toFixed(0)}%) | ` +
      `${row.timeouts ?? 0} | ${row.tokens ?? '—'} | ${formatDuration(row.durationMs)} | ${row.cost === null || row.cost === undefined ? '—' : `$${row.cost.toFixed(4)}`} |`,
    )
  })
  lines.push('')
  lines.push('Raw transcripts live under `results/runs/` (gitignored). Commit only this summary and the report path.')
  return lines.join('\n')
}

async function readCaseRows(resultsPath) {
  try {
    const detail = JSON.parse(await fs.readFile(resultsPath, 'utf8'))
    return (detail.cases ?? []).map(item => ({
      id: item.id,
      ok: item.ok,
      skipped: item.skipped,
      flaky: item.flaky,
      passRate: item.passRate,
      durationMs: (item.attempts ?? []).reduce((total, attempt) => total + (attempt.durationMs ?? 0), 0),
      tokens: (item.attempts ?? []).reduce((total, attempt) => total + (attempt.usage?.totalTokens ?? 0), 0),
      timeouts: (item.attempts ?? []).filter(attempt => attempt.timedOut).length,
    }))
  } catch {
    return []
  }
}

export async function suiteDigest(suite) {
  const text = (await fs.readFile(suite, 'utf8')).replace(/\r\n/g, '\n')
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms)) return '—'
  if (ms < 60_000) return `${(ms / 1000).toFixed(0)}s`
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`
}

function slugify(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'model'
}

function truncate(value, max) {
  return value.length > max ? `${value.slice(0, max)}…` : value
}
