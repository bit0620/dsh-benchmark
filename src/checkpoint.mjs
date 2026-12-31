import { createHash, randomUUID } from 'node:crypto'
import * as fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import { hostname } from 'node:os'
import path from 'node:path'
import { isDeepStrictEqual as equal } from 'node:util'
import { PACKAGE_ROOT, loadModels, readPackageVersion, resolveModels, resolveSuite, runBenchmark, runProcess } from './runner.mjs'
import { planSuite } from './suites.mjs'
import { assertVerifiableRoute, inspectTargets } from './profiles.mjs'
import { caseRows, summarizeRow } from './analysis.mjs'

const digest = data => createHash('sha256').update(data).digest('hex')
const hashFile = async file => digest(await fs.readFile(file))
const json = data => JSON.stringify(data, null, 2) + '\n'
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'))
const mode = 0o700
const done = entry => ['pass', 'fail'].includes(entry?.status)
const match = (actual, expected, label) => {
  if (!equal(actual, expected)) throw new Error('checkpoint drift: ' + label)
}
async function atomic(file, text) {
  const tmp = file + '.' + randomUUID() + '.tmp'
  await fs.writeFile(tmp, text, { flag: 'wx', mode: 0o600 })
  await fs.rename(tmp, file)
}

async function directory(file) {
  const stat = await fs.lstat(file)
  if (!stat.isDirectory()) throw new Error('expected a directory, not a link or file: ' + file)
}

// A unique marker prevents a stale-lock reaper from unlinking a newer owner's lock.
async function lock(dir) {
  const root = path.join(dir, '.lock')
  try {
    await fs.mkdir(root, { mode })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    await directory(root)
    const names = await fs.readdir(root)
    const locked = new Error('checkpoint directory locked: ' + dir)
    if (names.length !== 1 || !/^[0-9a-f-]{36}$/.test(names[0])) throw locked
    const marker = path.join(root, names[0])
    const owner = await read(marker)
    if (owner.host !== hostname() || !Number.isSafeInteger(owner.pid) || owner.pid < 1) throw locked
    try {
      process.kill(owner.pid, 0)
      throw locked
    } catch (e) {
      if (e.code !== 'ESRCH') throw locked
    }
    await fs.unlink(marker)
    await fs.rmdir(root)
    await fs.mkdir(root, { mode })
  }
  const marker = path.join(root, randomUUID())
  await fs.writeFile(marker, json({ host: hostname(), pid: process.pid }), { flag: 'wx', mode: 0o600 })
  return async () => {
    await fs.unlink(marker)
    await fs.rmdir(root)
  }
}

async function inputs(suite, modelsFile, caseIds, repeat) {
  const plan = await planSuite(suite, PACKAGE_ROOT, caseIds)
  const matrix = await hashFile(modelsFile)
  const models = await loadModels(modelsFile)
  match(await hashFile(modelsFile), matrix, 'matrix changed during read')
  const patches = await Promise.all(models.map(m => m.patchPath ? hashFile(m.patchPath) : null))
  assertVerifiableRoute(plan)
  const snapshot = {
    format: 1, version: await readPackageVersion(), node: process.version,
    suiteSha256: plan.hash, inputsSha256: plan.inputsHash, matrixSha256: matrix, patchSha256: patches,
    cases: plan.selected.map(c => c.id), models: models.map(m => m.name), repeat,
  }
  return { snapshot, models, selected: plan.selected }
}

async function executable(command, env) {
  const res = await runProcess(command, ['--version'], env, 30000)
  const version = res.stdout.trim().split(/\r?\n/)[0]
  if (res.exitCode !== 0 || !version || version === 'unknown') throw new Error('cannot identify checkpoint executable')
  const file = /[\\/]/.test(command) ? await hashFile(command) : null
  return { version, commandSha256: digest(command), fileSha256: file }
}

async function runtime(models, env) {
  const entry = createRequire(import.meta.url).resolve('dsh-regress')
  const bin = env.DSH_REGRESS_BIN || path.join(path.dirname(entry), 'bin', 'dsh-regress.js')
  const [dsh, engine, targets] = await Promise.all([
    executable(env.DSH_BIN || 'dsh', env), executable(bin, env), inspectTargets(models, env, runProcess),
  ])
  for (const [i, model] of models.entries()) {
    if (model.env?.DSH_BIN) targets[i].dsh = await executable(model.env.DSH_BIN, { ...env, ...model.env })
  }
  return { dsh, engine, targets }
}

async function inspectResult(folder, job, plan, single) {
  const file = path.join(folder, 'results.json')
  const text = await fs.readFile(file, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error
    return null
  })
  if (text == null) return { status: 'missing' }
  const report = JSON.parse(text)
  const { snapshot, runtime: rt } = plan
  const env = report.environment
  match([report.benchmark, report.version, report.suiteSha256, report.inputsSha256, report.repeat, report.caseIds],
    ['dsh-benchmark', snapshot.version, snapshot.suiteSha256, single.inputsHash, snapshot.repeat, job.id], 'recorded inputs')
  match([env.node, env.dsh, env.dshRegress], [snapshot.node, rt.dsh.version, rt.engine.version], 'engine')
  if (env.suiteChangedDuringRun || env.dshRegressChanged) throw new Error('checkpoint drift during evaluation')
  const [row] = report.rows
  match([report.rows.length, row?.model], [1, job.model], 'selected model')
  if (env.configuredTargets) {
    const { name, provider, model } = rt.targets.find(t => t.name === job.model)
    match(env.configuredTargets, [{ name, provider, model }], 'configured target')
  }
  const receipt = { resultSha256: digest(text) }
  if (row.error) return { ...receipt, status: 'blocked', reason: row.error }
  match(row.dshRegress, rt.engine.version, 'regression engine')
  match(row.cases.map(c => c.id), [job.id], 'case')
  if (!/^\d{17}$/.test(report.runId)) throw new Error('invalid run ID')
  const run = path.join(folder, 'runs', report.runId)
  const entries = await fs.readdir(run, { withFileTypes: true })
  if (entries.length !== 1 || !entries[0].isDirectory()) throw new Error('missing or ambiguous native results')
  const raw = await fs.readFile(path.join(run, entries[0].name, 'results.json'))
  const detail = JSON.parse(raw)
  const cases = caseRows(detail)
  // Tags are suite metadata. Older summaries omitted them, but any recorded
  // tags must agree with the selected task, including on unsealed recovery.
  const tags = single.selected[0].tags ?? []
  if (detail.cases[0]?.tags !== undefined) match(detail.cases[0].tags, tags, 'native case tags')
  if (cases.length === 1 && Object.hasOwn(row.cases[0], 'tags')) {
    cases[0].tags = tags.length ? tags : ['default']
  }
  match([detail.runId, detail.gate?.ok, cases], [row.runId, row.ok, row.cases], 'native results')
  receipt.nativeSha256 = digest(raw)
  const analysis = summarizeRow(row, snapshot.repeat)
  if (!analysis.complete) return { ...receipt, status: 'blocked', reason: analysis.excluded.join(', ') }
  return { ...receipt, status: row.ok ? 'pass' : 'fail', passedSamples: analysis.passedSamples, tokens: row.tokens }
}

async function save(dir, jobs, repeat) {
  const totals = { passed: 0, failed: 0, pending: 0 }
  const lines = ['# Checkpoint', '', '| Case | Model | Status | Attempts | Latest result |', '|---|---|---|---|---|']
  for (const job of jobs) {
    const last = job.attempts.at(-1)
    const status = last?.status || 'pending'
    totals[status === 'pass' ? 'passed' : status === 'fail' ? 'failed' : 'pending']++
    const link = last?.resultSha256 ? '[results](' + last.results + ')' : '—'
    lines.push('| ' + [job.id, job.model, status, job.attempts.length, link].join(' | ') + ' |')
  }
  const report = { complete: totals.pending === 0, ...totals, repeat, jobs }
  lines.splice(2, 0, totals.passed + ' passed · ' + totals.failed + ' failed · ' + totals.pending + ' pending · repeat ' + repeat, '')
  await atomic(path.join(dir, 'summary.json'), json(report))
  await atomic(path.join(dir, 'summary.md'), lines.join('\n') + '\n')
  return report
}

export async function runCheckpoint(input) {
  const { cwd = process.cwd(), env = process.env, caseIds, repeat = 1, resume = false,
    dryRun = false, log = () => {}, signal } = input
  if (!input.dir || !input.models) throw new Error('--models and --dir are required')
  if (!Number.isSafeInteger(repeat) || repeat < 1) throw new Error('invalid repeat')
  const dir = path.resolve(cwd, input.dir)
  const suite = resolveSuite(input.suite ?? 'all', cwd)
  const modelsFile = resolveModels(input.models, cwd)
  const load = () => inputs(suite, modelsFile, caseIds, repeat)
  const { snapshot, models, selected } = await load()
  const jobs = snapshot.cases.flatMap(id => snapshot.models.map(model => ({ id, model, attempts: [] })))
  const total = jobs.length * repeat
  if (!Number.isSafeInteger(total)) throw new Error('too many planned attempts')
  log(snapshot.cases.length + ' cases · ' + models.length + ' models · ' + total + ' attempts')
  const manifest = path.join(dir, 'plan.json')
  if (dryRun) {
    if (resume) match((await read(manifest)).snapshot, snapshot, 'saved inputs')
    log('dry run: no model or engine started')
    return { dryRun: true, plannedAttempts: total }
  }
  if (['models.example.json', 'models.matrix.example.json'].some(f => path.join(PACKAGE_ROOT, f) === modelsFile)) {
    throw new Error('copy and configure your own models.json before running')
  }
  if (selected.some(c => c.fixture && (dir === c.fixture || dir.startsWith(c.fixture + path.sep)))) {
    throw new Error('checkpoint directory cannot be inside a fixture')
  }
  let rt
  if (resume) await directory(dir)
  else {
    rt = await runtime(models, env)
    await fs.mkdir(path.dirname(dir), { recursive: true, mode })
    await fs.mkdir(dir, { mode })
  }
  const release = await lock(dir)
  try {
    const root = path.join(dir, 'jobs')
    const existing = resume ? await read(manifest) : null
    if (resume) match(existing.snapshot, snapshot, 'inputs or repeat')
    rt ??= await runtime(models, env)
    const plan = { snapshot, runtime: rt }
    if (resume) {
      match(existing, plan, 'engine or provider/model')
      await directory(root)
    } else {
      await fs.mkdir(root, { mode })
      await atomic(manifest, json(plan))
    }
    const prior = new Set(await fs.readdir(root))
    let summary
    for (const [index, job] of jobs.entries()) {
      signal?.throwIfAborted()
      const ordinal = String(index + 1).padStart(6, '0')
      const prefix = '[' + (index + 1) + '/' + jobs.length + '] ' + job.id + ' · ' + job.model + ' '
      const single = await planSuite(suite, PACKAGE_ROOT, job.id)
      const inspect = async (name, fresh) => {
        const folder = path.join(root, name)
        const receipt = path.join(folder, 'receipt.json')
        await directory(folder)
        if ((await fs.readdir(folder)).includes('drift')) throw new Error('checkpoint drift in ' + name)
        const result = await inspectResult(folder, job, plan, single)
        const priorReceipt = await read(receipt).catch(e => {
          if (e.code !== 'ENOENT') throw e
          return null
        })
        if (priorReceipt) {
          if (!equal(priorReceipt, result)) throw new Error('saved results changed for ' + job.id)
        } else {
          // Recover a finished native run after interruption between execution and sealing.
          if (!fresh) log(prefix + 'recover ' + result.status)
          await atomic(receipt, json(result))
        }
        job.attempts.push({ results: 'jobs/' + name + '/results.json', ...result })
      }
      const next = () => ordinal + '-' + (job.attempts.length + 1)
      while (prior.delete(next())) {
        if (done(job.attempts.at(-1))) throw new Error('duplicate completed job')
        await inspect(next(), false)
      }
      if (done(job.attempts.at(-1))) {
        log(prefix + 'skip ' + job.attempts.at(-1).status)
        continue
      }
      if (prior.size) throw new Error('unexpected or out-of-order job directories')
      const i = index % models.length
      const validate = async () => {
        match((await load()).snapshot, snapshot, 'inputs during evaluation')
        match(await runtime([models[i]], env), { ...rt, targets: [rt.targets[i]] }, 'engine or model during evaluation')
      }
      await validate()
      signal?.throwIfAborted()
      const name = next()
      const outDir = path.join(root, name)
      await fs.mkdir(outDir, { mode })
      log(prefix + 'run ' + (job.attempts.length + 1))
      await runBenchmark({ cwd, env, suite, models: modelsFile, modelName: job.model,
        outDir, caseIds: job.id, repeat, signal })
      try {
        await validate()
      } catch (error) {
        // Never accept an ambiguous run if a later --resume sees the old model again.
        await fs.writeFile(path.join(outDir, 'drift'), 'identity verification failed\n', { flag: 'wx' })
        throw error
      }
      await inspect(name, true)
      summary = await save(dir, jobs, repeat)
      const last = job.attempts.at(-1)
      log(prefix + last.status + (last.reason ? ' · ' + last.reason : ''))
      if (!done(last)) return summary
    }
    if (prior.size) throw new Error('unexpected job directories')
    return summary ?? await save(dir, jobs, repeat)
  } finally {
    await release()
  }
}
