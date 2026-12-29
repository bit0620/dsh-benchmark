import { runBenchmark } from './src/runner.mjs'

export const name = 'dsh-benchmark'
export const inject = ['tools']

/**
 * Register the benchmark_run tool. The runner is also a standalone CLI
 * (`dsh-benchmark`), so the plugin is a thin adapter over src/runner.mjs.
 */
export function apply(ctx) {
  ctx.tools.register({
    name: 'benchmark_run',
    description:
      'Run the DSH Benchmark suites (starter, long, hard, bugs, data, tools) against a model matrix of DSH profiles ' +
      'through dsh-regress, using real `dsh --profile headless` sessions and deterministic checks. ' +
      'Writes results.json and leaderboard.md under results/<runId>/. Returns per-model pass counts, ' +
      'tokens, timeouts, failed cases and the report paths.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        cwd: {
          type: 'string',
          description: 'Working directory. results/ is written here; defaults to the current workspace.',
        },
        suite: {
          type: 'string',
          description: 'Suite file, e.g. suite-bugs.yml (5), suite-data.yml (15), suite-tools.yml (15), or all for 50 tasks.',
        },
        models: {
          type: 'string',
          description: 'Path to the model matrix JSON. Defaults to ./models.json, else the bundled models.example.json (dry-run only).',
        },
        repeat: {
          type: 'integer',
          description: 'Run every case N times to detect flaky behaviour.',
        },
        caseIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Run only these case ids.',
        },
        timeout: {
          type: 'integer',
          description: 'Per-model outer timeout in minutes. Defaults to 45.',
        },
        dryRun: {
          type: 'boolean',
          description: 'Validate the suite and model matrix without starting any model.',
        },
        outDir: {
          type: 'string',
          description: 'Override the results directory. Defaults to results/<runId>.',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          runId: { type: 'string' },
          dryRun: { type: 'boolean' },
          suite: { type: 'string' },
          suiteSha256: { type: 'string' },
          resultsPath: { type: 'string' },
          leaderboardPath: { type: 'string' },
          tasks: { type: 'integer' },
          checks: { type: 'integer' },
          plannedAttempts: { type: 'integer' },
          models: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: true,
              properties: {
                model: { type: 'string' },
                profile: { type: 'string' },
                ok: { type: 'boolean' },
                passed: { type: 'integer' },
                total: { type: 'integer' },
                tokens: { type: 'integer' },
                timeouts: { type: 'integer' },
                durationMs: { type: 'number' },
                failedCases: { type: 'array', items: { type: 'string' } },
                flakyCases: { type: 'array', items: { type: 'string' } },
                report: { type: 'string' },
                error: { type: 'string' },
              },
              required: ['model'],
            },
          },
        },
        required: ['runId', 'suite', 'models'],
      },
      render: (_args, value) => [{ type: 'text', text: renderSummary(value) }],
    },
    timeoutMs: 6 * 60 * 60 * 1000,
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      if (!args || typeof args !== 'object') {
        throw new Error('benchmark_run requires an argument object')
      }
      if (args.repeat !== undefined && (!Number.isInteger(args.repeat) || args.repeat < 1)) {
        throw new Error('`repeat` must be a positive integer')
      }
      if (args.timeout !== undefined && (!Number.isInteger(args.timeout) || args.timeout < 1)) {
        throw new Error('`timeout` must be a positive integer (minutes)')
      }
      if (args.caseIds !== undefined &&
        (!Array.isArray(args.caseIds) || args.caseIds.length === 0 ||
          args.caseIds.some(id => typeof id !== 'string' || id.trim() === ''))) {
        throw new Error('`caseIds` must be a non-empty array of strings')
      }

      const result = await runBenchmark({
        cwd: args.cwd,
        suite: args.suite,
        models: args.models,
        repeat: args.repeat,
        caseIds: args.caseIds ? args.caseIds.join(',') : undefined,
        timeout: args.timeout,
        dryRun: args.dryRun === true,
        outDir: args.outDir,
        signal: exec.signal,
      })

      if (result.dryRun) {
        return {
          runId: '',
          dryRun: true,
          suite: result.suite,
          suiteSha256: result.suiteSha256,
          tasks: result.tasks,
          checks: result.checks,
          plannedAttempts: result.plannedAttempts,
          models: result.models.map(model => ({
            model: model.name,
            profile: model.profile ?? 'headless',
          })),
        }
      }

      const { report } = result
      return {
        runId: report.runId,
        dryRun: false,
        suite: report.suite,
        suiteSha256: report.suiteSha256,
        resultsPath: result.resultsPath,
        leaderboardPath: result.leaderboardPath,
        models: report.rows.map(row => ({
          model: row.model,
          profile: row.profile,
          ok: row.ok,
          passed: row.passed,
          total: row.total,
          tokens: row.tokens,
          timeouts: row.timeouts,
          durationMs: row.durationMs,
          failedCases: row.failedCases ?? [],
          flakyCases: row.flakyCases ?? [],
          report: row.report,
          analysis: row.analysis,
          error: row.error,
        })),
      }
    },
  })
}

function renderSummary(value) {
  const lines = [`dsh-benchmark: ${value.suite}`]
  if (value.dryRun) {
    lines.push(`dry run · ${value.models.length} model(s) · ${value.tasks} tasks · ${value.plannedAttempts} planned attempts · suite sha256 ${value.suiteSha256 ?? 'unknown'}`)
    for (const model of value.models) lines.push(`- ${model.model} (${model.profile})`)
    return lines.join('\n')
  }
  for (const row of value.models) {
    if (row.error) {
      lines.push(`${row.model}: error — ${row.error}`)
      continue
    }
    lines.push(
      `${row.model}: ${row.ok ? 'PASS' : 'FAIL'} ${row.passed}/${row.total} · ` +
      `${formatMs(row.durationMs)} · timeouts ${row.timeouts ?? 0} · tokens ${row.tokens ?? '—'}`,
    )
    if (row.failedCases?.length) lines.push(`  failed: ${row.failedCases.join(', ')}`)
    if (row.flakyCases?.length) lines.push(`  flaky: ${row.flakyCases.join(', ')}`)
    if (row.analysis?.samples) lines.push(`  samples: ${row.analysis.passedSamples}/${row.analysis.samples}`)
    for (const [reason, n] of Object.entries(row.analysis?.failures ?? {})) lines.push('  ' + reason + ': ' + n)
  }
  lines.push(`results: ${value.resultsPath}`)
  lines.push(`leaderboard: ${value.leaderboardPath}`)
  return lines.join('\n')
}

function formatMs(ms) {
  if (!Number.isFinite(ms)) return '—'
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`
}
