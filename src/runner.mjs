// The benchmark runner, usable both from the CLI (run.mjs) and from the DSH
// plugin entry (index.js). It never writes to stdout or exits the process:
// callers pass a `log` callback and get a result object back.
import { createHash } from 'node:crypto'
import { spawn } from 'cross-spawn'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { packs, planSuite, prepareModel } from './suites.mjs'
import { submissionDigests } from './holdout.mjs'
import { analysisMarkdown, caseRows, enrich, failureClusters, isDominated } from './analysis.mjs'
import { assertVerifiableRoute, inspectTargets } from './profiles.mjs'

export const PACKAGE_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

// dsh-regress exports its main module, but not its bin or package.json.
// Resolve relative to this package, even when the dependency is hoisted.
function engine(env) {
  if (env.DSH_REGRESS_BIN) return env.DSH_REGRESS_BIN
  const entry = createRequire(import.meta.url).resolve('dsh-regress')
  return path.join(path.dirname(entry), 'bin', 'dsh-regress.js')
}

function launch(command, args, options) {
  const js = /\.[cm]?js$/i.test(command)
  return spawn(js ? process.execPath : command, js ? [command, ...args] : args, {
    ...options, windowsHide: true,
  })
}

export function startRegress(args, env = process.env) {
  return launch(engine(env), args, { env, stdio: 'inherit' })
}

export async function readPackageVersion() {
  const text = await fs.readFile(path.join(PACKAGE_ROOT, 'package.json'), 'utf8')
  return JSON.parse(text).version
}

/** Resolve a suite file: the working directory first, then the package. */
export function resolveSuite(input, cwd = process.cwd()) {
  if (input === 'all') return 'all'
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
 * @param {string} [input.modelName]   Run just this named row without copying local credentials.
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
  if (repeat != null && (!Number.isSafeInteger(repeat) || repeat < 1)) throw new Error('invalid repeat')
  if (!Number.isFinite(timeout) || timeout <= 0 || timeout * 60000 > 2147483647) throw new Error('invalid timeout')
  const example = ['models.example.json', 'models.matrix.example.json'].some(name => modelsFile === path.join(PACKAGE_ROOT, name))
  if (!dryRun && example) throw new Error('no models.json found or example selected; copy the example to models.json and configure profiles')
  const plan = await planSuite(suite, PACKAGE_ROOT, caseIds)
  const matrix = await loadModels(modelsFile)
  const models = input.modelName === undefined ? matrix : matrix.filter(row => row.name === input.modelName)
  if (input.modelName !== undefined && models.length !== 1) throw new Error('unknown model name')
  const toVerify = models.filter(m => m.expectedModel || m.expectedProvider)
  if (toVerify.length) assertVerifiableRoute(plan)
  const repeats = repeat ?? plan.suite.repeat ?? 1

  if (dryRun) {
    const notes = []
    if (example) {
      notes.push(
        `note: using bundled ${path.basename(modelsFile)}; copy it to ${path.join(cwd, 'models.json')} and edit the profiles`,
      )
    }
    return {
      dryRun: true,
      suite,
      modelsFile,
      models,
      suiteSha256: plan.hash,
      inputsSha256: plan.inputsHash,
      tasks: plan.selected.length,
      checks: plan.selected.reduce((n, item) => n + item.checks.length, 0),
      plannedAttempts: models.length * plan.selected.length * repeats,
      caseIds: caseIds ?? null,
      notes,
      packageVersion,
    }
  }

  const executable = engine(env)
  const environment = await captureEnvironment(env, executable)
  const verified = await inspectTargets(toVerify, env, runProcess)
  if (verified.length) environment.configuredTargets = verified
  const suiteHash = plan.hash
  const startedAt = new Date()
  const runId = startedAt.toISOString().replace(/[-:T.]/g, '').slice(0, 17)
  const summaryDir = outDir ? path.resolve(cwd, outDir) : path.join(cwd, 'results', runId)
  const rawDir = outDir
    ? path.join(summaryDir, 'runs', runId)
    : path.join(cwd, 'results', 'runs', runId)
  await fs.mkdir(summaryDir, { recursive: true })
  await fs.mkdir(path.dirname(rawDir), { recursive: true })
  await fs.mkdir(rawDir)

  const rows = []
  for (const model of models) {
    if (signal?.aborted) throw new Error('benchmark run aborted')
    const slug = slugify(model.name)
    const modelOutDir = path.join(rawDir, slug)
    await fs.mkdir(modelOutDir)
    const modelEnv = { ...env, ...model.env }
    const effective = await prepareModel(plan, suite, model, modelOutDir, modelEnv)
    const dsh = toVerify.includes(model) ? await captureVersion(modelEnv.DSH_BIN ?? 'dsh', modelEnv) : undefined
    const dshRegress = await captureVersion(executable, modelEnv)
    log(`\n▶ ${model.name} (${model.profile ?? 'headless'})`)

    const cliArgs = [
      'run',
      effective,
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
      executable,
      cliArgs,
      modelEnv,
      timeout * 60 * 1000,
      signal,
    )
    if (signal?.aborted) throw new Error('benchmark run aborted')

    let summary = null
    if (result.exitCode === 0 || result.stdout.trim() !== '') {
      summary = parseJsonSummary(result.stdout)
    }
    if (!summary?.gate || !summary?.summary || !summary?.paths?.results || result.timedOut || result.aborted) {
      rows.push({
        model: model.name,
        profile: model.profile ?? 'headless',
        ok: false,
        error: result.timedOut ? 'runner-timeout' : result.aborted ? 'cancelled' : 'runner-error',
        exitCode: result.exitCode,
      })
      log('  ✖ no result')
      continue
    }

    const raw = await readDetail(path.join(modelOutDir, 'results.json'))
    const cases = raw ? caseRows(raw) : []
    if (cases.length !== plan.selected.length || cases.some((c, i) => c.id !== plan.selected[i].id) ||
        cases.length !== summary.summary.total || cases.filter(c => c.ok).length !== summary.summary.passed) {
      rows.push({ model: model.name, profile: model.profile ?? 'headless', ok: false, error: 'invalid-results' })
      log('  ✖ missing or inconsistent case results')
      continue
    }
    for (let i = 0; i < cases.length; i++) {
      cases[i].tags = plan.selected[i].tags?.length ? [...plan.selected[i].tags] : ['default']
    }
    const builtin = plan.all || packs.some(name => path.join(PACKAGE_ROOT, name) === suite)
    const submissionSha256 = builtin ? await submissionDigests(modelOutDir, raw) : undefined
    rows.push({
      model: model.name,
      profile: model.profile ?? 'headless',
      ok: summary.gate.ok,
      submissionSha256,
      passRate: summary.summary.passRate,
      passed: summary.summary.passed,
      total: summary.summary.total,
      tokens: summary.summary.usage.totalTokens,
      timeouts: summary.summary.timeouts ?? 0,
      cost: summary.summary.estimatedCostUsd,
      pricing: model.pricing ?? plan.suite.pricing ?? null,
      durationMs: summary.durationMs,
      failedCases: summary.summary.failedCases,
      flakyCases: summary.summary.flakyCases ?? [],
      runId: summary.runId,
      report: path.relative(cwd, path.join(modelOutDir, 'report.html')),
      cases,
      dsh,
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

  const after = await planSuite(suite, PACKAGE_ROOT, caseIds)
  if (after.hash !== suiteHash || after.inputsHash !== plan.inputsHash) environment.suiteChangedDuringRun = true

  const report = {
    benchmark: 'dsh-benchmark',
    version: packageVersion,
    runId,
    environment,
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    suite: plan.all ? 'all' : path.relative(cwd, suite),
    suiteSha256: suiteHash,
    inputsSha256: plan.inputsHash,
    repeat: repeats,
    caseIds: caseIds ?? null,
    rows,
  }
  enrich(report)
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
  const slugs = new Set()
  return Promise.all(models.map(async (model, index) => {
    if (!model || typeof model !== 'object' || typeof model.name !== 'string' || !model.name.trim() || /[|\r\n]/.test(model.name)) {
      throw new Error(`${modelsFile}[${index}] needs a string name`)
    }
    const slug = slugify(model.name)
    if (slugs.has(slug)) throw new Error('duplicate model name or output directory: ' + slug)
    slugs.add(slug)
    if (model.profile !== undefined && (typeof model.profile !== 'string' || !model.profile.trim())) throw new Error('invalid profile')
    for (const key of ['expectedProvider', 'expectedModel']) {
      if (model[key] !== undefined && (typeof model[key] !== 'string' || !model[key].trim())) throw new Error('invalid ' + key)
    }
    if (model.args !== undefined && (!Array.isArray(model.args) || model.args.some(arg => typeof arg !== 'string' ||
      /^--(case|out|repeat|profile|replay|allow-fail|retry-timeouts|cwd|json|junit)(=|$)/.test(arg)))) throw new Error('invalid or conflicting model arguments')
    if (model.env !== undefined && (!model.env || typeof model.env !== 'object' || Array.isArray(model.env))) throw new Error('invalid model env')
    if (model.pricing !== undefined) {
      const keys = ['inputPerMTok', 'outputPerMTok', 'cacheReadPerMTok']
      if (!model.pricing || !keys.slice(0, 2).every(k => Object.hasOwn(model.pricing, k)) ||
          Object.entries(model.pricing).some(([k, v]) => !keys.includes(k) || !Number.isFinite(v) || v < 0)) {
        throw new Error('invalid model pricing: specify non-negative inputPerMTok and outputPerMTok')
      }
    }
    delete model.patchPath
    if (model.patch !== undefined) {
      if (typeof model.patch !== 'string' || !model.patch) throw new Error('invalid DSH patch')
      model.patchPath = path.resolve(path.dirname(modelsFile), model.patch)
      await fs.access(model.patchPath)
    }
    return model
  }))
}

async function captureEnvironment(env, executable) {
  const [dsh, dshRegress] = await Promise.all([
    captureVersion(env.DSH_BIN ?? 'dsh', env),
    captureVersion(executable, env),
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
  return result.exitCode === 0 ? result.stdout.trim().split(/\r?\n/)[0] || 'unknown' : 'unknown'
}

export function runProcess(command, args, env, timeoutMs, signal) {
  return new Promise(resolve => {
    let child
    try {
      child = launch(command, args, {
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      resolve({ exitCode: null, stdout: '', stderr: error.message })
      return
    }

    let stdout = ''
    let stderr = ''
    let settled = false
    let timedOut = false
    let aborted = false
    const timer = setTimeout(() => { timedOut = true; killTree(child) }, timeoutMs)
    const onAbort = () => { aborted = true; killTree(child) }
    if (signal?.aborted) onAbort()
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
      resolve({ exitCode, stdout, timedOut, aborted, stderr: stderr + (error ? `\n${error}` : '') })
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
  const entries = rows.map(row => ({ model: row.model, passRate: row.passRate, tokens: row.tokens, ms: row.durationMs }))
  const dominated = new Set(entries.filter(entry => isDominated(entry, entries)).map(entry => entry.model))
  const clusters = row => {
    const counts = failureClusters(row.analysis?.failures ?? row.failures ?? {})
    const labels = { checks: '检查', tool: '工具', timeout: '超时', config: '配置', infra: '基础设施', other: '其他' }
    const parts = Object.entries(counts).filter(([, n]) => n > 0).map(([key, n]) => labels[key] + '×' + n)
    return parts.length ? parts.join('、') : '—'
  }
  const costPerPassed = row => row.cost != null && row.passed > 0 ? '$' + (row.cost / row.passed).toFixed(4) : '—'
  const lines = [
    `# DSH Benchmark · ${report.runId}`,
    '',
    `Suite: \`${report.suite}\` · SHA-256 \`${report.suiteSha256 ?? 'unknown'}\` · repeat: ${report.repeat ?? 1}` +
    `${report.caseIds ? ` · cases: ${report.caseIds}` : ''} · generated ${report.finishedAt}`,
    '',
    '| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost | Cost/passed | Pareto | 主要失败 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ]
  let rank = 0
  rows.forEach(row => {
    if (!row.passRate && row.passRate !== 0) {
      lines.push(`| — | ${row.model} | error | — | — | — | — | — | — | — | — |`)
      return
    }
    const exclude = row.analysis?.complete === false || report.environment?.suiteChangedDuringRun || report.environment?.dshRegressChanged
    lines.push(
      `| ${exclude ? '—' : ++rank} | ${row.model} | ${exclude ? 'excluded' : row.ok ? 'pass' : 'fail'} | ${row.passed}/${row.total} (${(row.passRate * 100).toFixed(1).replace(/\.0$/, '')}%) | ` +
      `${row.timeouts ?? 0} | ${row.tokens ?? '—'} | ${formatDuration(row.durationMs)} | ${row.cost === null || row.cost === undefined ? '—' : `$${row.cost.toFixed(4)}`} | ` +
      `${costPerPassed(row)} | ${exclude ? '—' : dominated.has(row.model) ? '被支配' : '前沿'} | ${exclude ? '—' : clusters(row)} |`,
    )
  })
  lines.push('')
  lines.push('`Pareto` marks configurations on the cost–quality frontier: no other row has an equal-or-higher pass rate with equal-or-lower tokens and time. `主要失败` groups failure signals by type.', '')
  if (report.environment?.suiteChangedDuringRun || report.environment?.dshRegressChanged) lines.push('**Inputs or runner changed during the run. Do not compare these rows.**', '')
  lines.push(analysisMarkdown(report), '')
  lines.push('Estimated costs use configured prices, not invoices. Keep raw transcripts local under `results/runs/`.')
  return lines.join('\n')
}

async function readDetail(resultsPath) {
  try {
    const detail = JSON.parse(await fs.readFile(resultsPath, 'utf8'))
    return Array.isArray(detail.cases) ? detail : null
  } catch {
    return null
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
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') ||
    'model-' + createHash('sha256').update(value).digest('hex').slice(0, 10)
}
