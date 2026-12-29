#!/usr/bin/env node
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { readPackageVersion, runBenchmark, startRegress } from './src/runner.mjs'

const packageVersion = await readPackageVersion()
const commands = new Map([
  ['checkpoint', 'checkpoint.mjs'], ['dashboard', 'dashboard.mjs'],
  ['holdout', 'holdout.mjs'], ['gate', 'compare-runs.mjs'],
])

try {
  const [command, ...args] = process.argv.slice(2)
  if (command === 'regress' || commands.has(command)) {
    const child = command === 'regress' ? startRegress(args) : spawn(process.execPath, [
      fileURLToPath(new URL('./scripts/' + commands.get(command), import.meta.url)),
      ...(command === 'gate' ? ['--gate'] : []), ...args,
    ], { stdio: 'inherit', windowsHide: true })
    const interrupt = () => child.kill('SIGINT')
    const terminate = () => child.kill('SIGTERM')
    process.once('SIGINT', interrupt)
    process.once('SIGTERM', terminate)
    try {
      const [code, signal] = await once(child, 'close')
      process.exitCode = code ?? (signal === 'SIGINT' ? 130 : signal === 'SIGTERM' ? 143 : 2)
    } finally {
      process.off('SIGINT', interrupt)
      process.off('SIGTERM', terminate)
    }
  } else {
    await benchmark(process.argv.slice(2))
  }
} catch (error) {
  process.stderr.write(`dsh-benchmark: ${error.message}\n`)
  process.exitCode = 2
}

async function benchmark(argv) {
  const options = parseArgs(argv)
  if (options.showVersion) {
    process.stdout.write(`${packageVersion}\n`)
    process.exit(0)
  }

  if (options.dryRun) {
    const result = await runBenchmark({
      cwd: process.cwd(),
      suite: options.suite,
      models: options.models,
      caseIds: options.case,
      repeat: options.repeat,
      dryRun: true,
    })
    process.stdout.write(`suite: ${result.suite}\n`)
    process.stdout.write(`models file: ${result.modelsFile}\n`)
    for (const note of result.notes) process.stdout.write(`${note}\n`)
    process.stdout.write(`suite sha256: ${result.suiteSha256}\n`)
    process.stdout.write(`tasks: ${result.tasks} · checks: ${result.checks} · planned attempts: ${result.plannedAttempts}\n`)
    if (result.caseIds) process.stdout.write(`cases: ${result.caseIds}\n`)
    process.stdout.write(`models: ${result.models.length}\n`)
    for (const model of result.models) {
      process.stdout.write(`- ${model.name} (profile ${model.profile ?? 'headless'})\n`)
    }
    process.stdout.write('dry run: no simulations started\n')
  } else {
    const { report } = await runBenchmark({
      cwd: process.cwd(),
      suite: options.suite,
      models: options.models,
      repeat: options.repeat,
      caseIds: options.case,
      timeout: options.timeout,
      log: line => process.stdout.write(`${line}\n`),
    })
    if (report.rows.some(row => row.error || !row.analysis.complete) || report.environment.suiteChangedDuringRun ||
        report.environment.dshRegressChanged) process.exitCode = 2
    else if (options.strict && report.rows.some(row => !row.ok)) process.exitCode = 1
  }
}

function parseArgs(argv) {
  const parsed = { suite: undefined, models: undefined, repeat: undefined, case: undefined, timeout: 45, dryRun: false, showVersion: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (['--suite', '--models', '--repeat', '--case', '--timeout'].includes(arg) &&
      (!argv[index + 1]?.trim() || argv[index + 1].startsWith('--'))) throw new Error(arg + ' needs a value')
    if (arg === '--dry-run') parsed.dryRun = true
    else if (arg === '--strict') parsed.strict = true
    else if (arg === '--suite') parsed.suite = argv[++index]
    else if (arg === '--models') parsed.models = argv[++index]
    else if (arg === '--repeat') parsed.repeat = Number(argv[++index])
    else if (arg === '--case') parsed.case = argv[++index]
    else if (arg === '--timeout') parsed.timeout = Number(argv[++index])
    else if (arg === '--version' || arg === '-v') parsed.showVersion = true
    else if (arg === '--help' || arg === '-h') {
      process.stdout.write(help())
      process.exit(0)
    } else throw new Error('unknown option: ' + arg)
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

function help() {
  return `dsh-benchmark · runner for the DSH Benchmark suites

Usage:
  dsh-benchmark [options]
  dsh-benchmark regress init <directory>
  dsh-benchmark regress run <suite.yml> [--baseline <results.json>] [--junit <file>]
  dsh-benchmark regress --help
  dsh-benchmark checkpoint --models <file> --dir <new-directory> [--resume] [--dry-run]
  dsh-benchmark holdout <results.json> [private-test-directory] [--diagnose-timeouts]
  dsh-benchmark dashboard <results.json> [holdout.json]
  dsh-benchmark gate <baseline.json> <candidate.json>

Options:
  --suite <file>     Suite file or all (all six bundled packs). Default: suite.yml
  --models <file>    Model matrix (default: ./models.json, else models.example.json)
  --case <ids>       Comma-separated case ids (passed to dsh-regress)
  --repeat <n>       Repeat each case n times
  --timeout <min>    Per-model outer timeout in minutes (default 45)
  --dry-run          Validate inputs without running models
  --strict           Exit 1 if any model fails its gate (runner errors exit 2)
  --version, -v      Print the version
  --help, -h         Show this help

Paths:
  models.json and results/ live in the current directory.
  Suites and fixtures ship with the package unless you pass your own --suite.

Environment:
  DSH_BIN            dsh executable (default: dsh)
  DSH_REGRESS_BIN    Optional override for the installed dsh-regress engine

Inside DSH, the same runner is exposed as the \`benchmark_run\` tool by the
plugin entry (index.js).
`
}
