#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { spawn } from 'cross-spawn'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const packageRoot = path.dirname(fileURLToPath(import.meta.url))
const workDir = process.cwd()
const options = parseArgs(process.argv.slice(2))
const packageVersion = JSON.parse(
  await fs.readFile(path.join(packageRoot, 'package.json'), 'utf8'),
).version

if (options.showVersion) {
  process.stdout.write(`${packageVersion}\n`)
  process.exit(0)
}

const suite = resolveSuite(options.suite)
const modelsFile = resolveModels(options.models, options.modelsExplicit)
const repeat = options.repeat
const caseIds = options.case

try {
  if (options.dryRun) {
    await dryRun()
  } else {
    await run()
  }
} catch (error) {
  process.stderr.write(`dsh-benchmark: ${error.message}\n`)
  process.exit(1)
}

async function dryRun() {
  await fs.access(suite)
  const models = await loadModels()
  process.stdout.write(`suite: ${suite}\n`)
  process.stdout.write(`models file: ${modelsFile}\n`)
  if (modelsFile === path.join(packageRoot, 'models.example.json')) {
    process.stdout.write(
      `note: using bundled models.example.json; copy it to ${path.join(workDir, 'models.json')} and edit the profiles\n`,
    )
  }
  process.stdout.write(`suite sha256: ${await suiteDigest()}\n`)
  if (caseIds) process.stdout.write(`cases: ${caseIds}\n`)
  process.stdout.write(`models: ${models.length}\n`)
  for (const model of models) {
    process.stdout.write(`- ${model.name} (profile ${model.profile ?? 'headless'})\n`)
  }
  process.stdout.write('dry run: no simulations started\n')
}

async function run() {
  if (modelsFile === path.join(packageRoot, 'models.example.json')) {
    throw new Error(
      `no models.json found in ${workDir}; copy ${modelsFile} to ` +
      `${path.join(workDir, 'models.json')} and edit the profiles, or pass --models <file>`,
    )
  }
  const models = await loadModels()
  const environment = await captureEnvironment()
  const suiteHash = await suiteDigest()
  const startedAt = new Date()
  const runId = startedAt.toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const summaryDir = path.join(workDir, 'results', runId)
  const rawDir = path.join(workDir, 'results', 'runs', runId)
  await fs.mkdir(summaryDir, { recursive: true })
  await fs.mkdir(rawDir, { recursive: true })

  const rows = []
  for (const model of models) {
    const slug = slugify(model.name)
    const outDir = path.join(rawDir, slug)
    const dshRegress = await captureVersion(process.env.DSH_REGRESS_BIN ?? 'dsh-regress')
    process.stdout.write(`\n▶ ${model.name} (${model.profile ?? 'headless'})\n`)

    const cliArgs = [
      'run',
      suite,
      '--profile',
      model.profile ?? 'headless',
      '--json',
      '--quiet',
      '--out',
      outDir,
      ...(caseIds ? ['--case', caseIds] : []),
      ...(repeat ? ['--repeat', String(repeat)] : []),
      ...(model.args ?? []),
    ]

    const result = await runProcess(
      process.env.DSH_REGRESS_BIN ?? 'dsh-regress',
      cliArgs,
      { ...process.env, ...(model.env ?? {}) },
      options.timeout * 60 * 1000,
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
      process.stdout.write(`  ✖ no result\n`)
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
      report: path.relative(workDir, summary.paths.reportHtml),
      cases: await readCaseRows(summary.paths.results),
      dshRegress,
      envKeys: Object.keys(model.env ?? {}),
    })
    process.stdout.write(
      `  ${summary.gate.ok ? '✔' : '✖'} ${summary.summary.passed}/${summary.summary.total} ` +
      `(${(summary.summary.passRate * 100).toFixed(0)}%)\n`,
    )
  }

  const versions = new Set(rows.map(row => row.dshRegress).filter(value => value && value !== 'unknown'))
  if (versions.size > 1) environment.dshRegressChanged = true

  const suiteHashAfter = await suiteDigest()
  if (suiteHashAfter !== suiteHash) environment.suiteChangedDuringRun = true

  const report = {
    benchmark: 'dsh-benchmark',
    version: packageVersion,
    runId,
    environment,
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    suite: path.relative(workDir, suite),
    suiteSha256: suiteHash,
    repeat: repeat ?? 1,
    caseIds: caseIds ?? null,
    rows,
  }
  await fs.writeFile(
    path.join(summaryDir, 'results.json'),
    `${JSON.stringify(report, null, 2)}\n`,
  )
  const leaderboard = renderLeaderboard(report)
  await fs.writeFile(path.join(summaryDir, 'leaderboard.md'), leaderboard)
  process.stdout.write(`\n${leaderboard}\n`)
  process.stdout.write(`saved ${path.join(summaryDir, 'results.json')}\n`)
}

async function loadModels() {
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

async function captureEnvironment() {
  const [dsh, dshRegress] = await Promise.all([
    captureVersion(process.env.DSH_BIN ?? 'dsh'),
    captureVersion(process.env.DSH_REGRESS_BIN ?? 'dsh-regress'),
  ])
  return {
    node: process.version,
    platform: `${process.platform} ${os.release()}`,
    dsh,
    dshRegress,
  }
}

async function captureVersion(command) {
  const result = await runProcess(command, ['--version'], process.env, 30_000)
  return (result.stdout || result.stderr).trim() || 'unknown'
}

function runProcess(command, args, env, timeoutMs) {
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

function renderLeaderboard(report) {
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

async function suiteDigest() {
  const text = (await fs.readFile(suite, 'utf8')).replace(/\r\n/g, '\n')
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

function formatDuration(ms) {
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

function resolveSuite(input) {
  const name = input ?? 'suite.yml'
  const fromWorkDir = path.resolve(workDir, name)
  if (existsSync(fromWorkDir)) return fromWorkDir
  const fromPackage = path.resolve(packageRoot, name)
  if (existsSync(fromPackage)) return fromPackage
  throw new Error(`suite not found: tried ${fromWorkDir} and ${fromPackage}`)
}

function resolveModels(input, explicit) {
  if (explicit) {
    const fromWorkDir = path.resolve(workDir, input)
    if (existsSync(fromWorkDir)) return fromWorkDir
    const fromPackage = path.resolve(packageRoot, input)
    if (existsSync(fromPackage)) return fromPackage
    throw new Error(`models file not found: tried ${fromWorkDir} and ${fromPackage}`)
  }
  const local = path.join(workDir, 'models.json')
  return existsSync(local) ? local : path.join(packageRoot, 'models.example.json')
}

function parseArgs(argv) {
  const parsed = { suite: undefined, models: undefined, repeat: undefined, case: undefined, timeout: 45, dryRun: false, modelsExplicit: false, showVersion: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--dry-run') parsed.dryRun = true
    else if (arg === '--suite') parsed.suite = argv[++index]
    else if (arg === '--models') {
      parsed.models = argv[++index]
      parsed.modelsExplicit = true
    }
    else if (arg === '--repeat') parsed.repeat = Number(argv[++index])
    else if (arg === '--case') parsed.case = argv[++index]
    else if (arg === '--timeout') parsed.timeout = Number(argv[++index])
    else if (arg === '--version' || arg === '-v') parsed.showVersion = true
    else if (arg === '--help' || arg === '-h') {
      process.stdout.write(`dsh-benchmark · runner for the DSH Benchmark suites

Usage:
  dsh-benchmark [options]

Options:
  --suite <file>     Suite file (default: ./suite.yml, else the bundled suite.yml)
  --models <file>    Model matrix (default: ./models.json, else models.example.json)
  --case <ids>       Comma-separated case ids (passed to dsh-regress)
  --repeat <n>       Repeat each case n times
  --timeout <min>    Per-model outer timeout in minutes (default 45)
  --dry-run          Validate inputs without running models
  --version, -v      Print the version
  --help, -h         Show this help

Paths:
  models.json and results/ live in the current directory.
  Suites and fixtures ship with the package unless you pass your own --suite.

Environment:
  DSH_BIN            dsh executable (default: dsh)
  DSH_REGRESS_BIN    dsh-regress executable (default: dsh-regress)
`)
      process.exit(0)
    }
  }
  if (parsed.repeat !== undefined && (!Number.isInteger(parsed.repeat) || parsed.repeat < 1)) {
    throw new Error('--repeat must be a positive integer')
  }
  if (parsed.case !== undefined && (typeof parsed.case !== 'string' || parsed.case.trim() === '')) {
    throw new Error('--case needs comma-separated case ids')
  }
  if (!Number.isFinite(parsed.timeout) || parsed.timeout <= 0) {
    throw new Error('--timeout must be a positive number of minutes')
  }
  return parsed
}