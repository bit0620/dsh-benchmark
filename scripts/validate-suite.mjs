#!/usr/bin/env node
/**
 * Static checks run without invoking any fixture code. --run executes local
 * Node tests in fresh copies. --solutions additionally replaces src/index.js
 * in a second copy with the matching repository-only reference implementation.
 */
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { parse as parseYaml } from 'yaml'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const exec = promisify(execFile)
const tempRoot = path.join(root, '.tmp-validate')

const CHECK_TYPES = new Set([
  'command',
  'file_exists',
  'file_contains',
  'file_not_contains',
  'file_matches',
  'file_sha256',
  'json',
  'regex',
  'judge',
])

function fail(message) {
  throw new Error(message)
}

function warn(message) {
  process.stdout.write(`warn: ${message}\n`)
}

function resolveInside(base, relative, label) {
  const target = path.resolve(base, relative)
  if (target !== base && !target.startsWith(base + path.sep)) {
    fail(`${label}: path escapes the fixture directory: ${relative}`)
  }
  return target
}

function digest(content, raw) {
  const bytes = raw === true
    ? content
    : Buffer.from(content.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')
  return createHash('sha256').update(bytes).digest('hex')
}

function checkHash(fixtureDir, check, label) {
  const file = resolveInside(fixtureDir, check.path, label)
  if (!existsSync(file)) fail(`${label}: pinned file does not exist in fixture: ${check.path}`)
  const actual = digest(readFileSync(file), check.raw)
  if (actual !== check.sha256) {
    fail(`${label}: sha256 mismatch for ${check.path}: expected ${check.sha256}, actual ${actual}`)
  }
}

function validateCase(testCase, index, solutions) {
  const label = `case[${index}]${testCase?.id ? ` (${testCase.id})` : ''}`
  if (!testCase || typeof testCase !== 'object') fail(`${label}: not an object`)
  const { id, task, fixture, timeoutMs, tags, checks } = testCase
  if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id)) {
    fail(`${label}: invalid case id`)
  }
  if (typeof task !== 'string' || !task.trim()) fail(`${label}: missing task prompt`)
  if (timeoutMs !== undefined && (!Number.isInteger(timeoutMs) || timeoutMs <= 0)) {
    warn(`${label}: timeoutMs should be a positive integer`)
  }
  if (tags !== undefined && (!Array.isArray(tags) || tags.some(tag => typeof tag !== 'string'))) {
    warn(`${label}: tags should be an array of strings`)
  }
  if (!Array.isArray(checks) || !checks.length) fail(`${label}: checks must be a non-empty array`)

  let fixtureDir
  if (fixture !== undefined) {
    if (typeof fixture !== 'string' || !fixture.trim()) fail(`${label}: fixture must be a non-empty string`)
    fixtureDir = resolveInside(root, fixture, label)
    if (fixtureDir === root || !statSync(fixtureDir, { throwIfNoEntry: false })?.isDirectory()) {
      fail(`${label}: fixture directory does not exist or is the project root: ${fixture}`)
    }
  }
  const pins = checks.filter(check => check?.type === 'file_sha256')
  const pinnedPaths = new Set(pins.map(pin => pin.path))
  let testArgs
  for (const [i, check] of checks.entries()) {
    const where = `${label} check[${i}]`
    if (!CHECK_TYPES.has(check?.type)) fail(`${where}: unknown check type ${check?.type}`)
    if (check.type === 'command') {
      if (typeof check.run !== 'string' || !check.run.trim()) fail(`${where}: command check needs a run string`)
      // Only run Node's test runner. Never forward arbitrary suite commands to a shell.
      const parts = check.run.trim().split(/\s+/)
      if (parts[0] === 'node' && parts[1] === '--test') {
        testArgs = parts.slice(2)
        if (testArgs.some(file => !/^test\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(file))) {
          if (solutions) fail(`${where}: only plain test/<filename> arguments are supported`)
          // Preserve the legacy node --test discovery for custom commands.
          testArgs = []
        }
        if (solutions && (check.expectExit ?? 0) !== 0) fail(`${where}: tests must expect exit 0`)
      }
    }
    if (check.type.startsWith('file_') || check.type === 'json') {
      if (typeof check.path !== 'string' || !check.path.trim()) fail(`${where}: ${check.type} needs a path`)
      if (fixtureDir) resolveInside(fixtureDir, check.path, where)
    }
    if (check.type === 'file_sha256') {
      if (typeof check.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(check.sha256)) {
        fail(`${where}: sha256 must be 64 lowercase hex characters`)
      }
      if (fixtureDir) checkHash(fixtureDir, check, where)
    }
    if (check.type === 'file_contains' || check.type === 'file_not_contains') {
      if (typeof check.text !== 'string') fail(`${where}: ${check.type} needs text`)
      if (fixtureDir && pinnedPaths.has(check.path) && !check.regex) {
        const text = readFileSync(resolveInside(fixtureDir, check.path, where), 'utf8')
        if (text.includes(check.text) !== (check.type === 'file_contains')) {
          fail(`${where}: ${check.type} conflicts with the pinned fixture file`)
        }
      }
    }
    if ((check.type === 'file_matches' || check.type === 'regex') && typeof check.pattern !== 'string') {
      fail(`${where}: ${check.type} needs pattern`)
    }
    if (check.type === 'json' && typeof check.pathExpr !== 'string') fail(`${where}: json needs pathExpr`)
  }

  if (solutions) {
    if (!fixtureDir || !existsSync(path.join(fixtureDir, 'src/index.js')) || !testArgs) {
      fail(`${label}: reference checks require src/index.js and a node --test command`)
    }
    const tests = testArgs.length ? testArgs : ['test/index.test.js']
    for (const file of tests) {
      if (!pinnedPaths.has(file)) fail(`${label}: missing file_sha256 for ${file}`)
    }
  }
  return { id, fixtureDir, testArgs, pins, solutions }
}

export function inspectSuite(name, { solutions = false } = {}) {
  const suitePath = path.resolve(root, name)
  if (!existsSync(suitePath)) fail(`suite not found: ${suitePath}`)
  const suite = parseYaml(readFileSync(suitePath, 'utf8'))
  if (!Array.isArray(suite?.cases) || !suite.cases.length) fail('suite.cases must be a non-empty array')
  const timeout = suite.dsh?.timeoutMs
  if (timeout !== undefined && (!Number.isInteger(timeout) || timeout <= 0)) {
    warn('suite.dsh.timeoutMs should be a positive integer')
  }
  const seen = new Set()
  const cases = suite.cases.map((item, index) => {
    const result = validateCase(item, index, solutions)
    if (seen.has(item.id)) fail(`duplicate case id: ${item.id}`)
    seen.add(item.id)
    return result
  })
  return { name, cases, checks: suite.cases.reduce((n, item) => n + item.checks.length, 0) }
}

async function runNodeTest(cwd, args) {
  let stdout, code = 0
  // The validator may itself be invoked by node:test. Treat each fixture
  // as an independent test run so that it produces its own TAP summary.
  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT
  try {
    const child = await exec(process.execPath, ['--test', '--test-reporter=tap', ...args], {
      cwd, env, timeout: 120_000, windowsHide: true, killSignal: 'SIGKILL',
    })
    stdout = child.stdout
  } catch (error) {
    // Spawn errors, signals, timeouts and output overflow are never valid failures.
    if (error.killed || error.signal || error.code !== 1) throw error
    stdout = error.stdout
    code = 1
  }
  const count = field => Number(stdout.match(new RegExp(`^# ${field} (\\d+)`, 'm'))?.[1])
  const tests = count('tests')
  if (!tests) fail('no TAP tests were reported')
  const assertion = /^\s+code: ['"]?ERR_ASSERTION['"]?\s*$/m.test(stdout)
  return { code, tests, passed: count('pass'), failed: count('fail'), assertion, detail: stdout.slice(0, 900) }
}

async function runFixture(item, dir) {
  const { id, fixtureDir, pins, testArgs, solutions } = item
  async function attempt(stage, solution) {
    const cwd = path.join(dir, stage)
    await fs.cp(fixtureDir, cwd, { recursive: true })
    if (solution) await fs.copyFile(solution, path.join(cwd, 'src/index.js'))
    const result = await runNodeTest(cwd, testArgs)
    for (const pin of pins) checkHash(cwd, pin, stage)
    return result
  }

  const original = await attempt('original')
  if (!original.code) fail('fixture tests already pass; the task cannot discriminate')
  if (!original.failed || (solutions && !original.assertion)) {
    fail(`expected failing tests${solutions ? ' with ERR_ASSERTION' : ''}\n${original.detail}`)
  }
  if (!solutions) {
    process.stdout.write(`ok ${id}: fixture fails as expected (exit 1)\n`)
    return 0
  }
  const reference = await attempt('reference', path.join(root, 'test/solutions', id + '.js'))
  if (reference.code || reference.passed !== reference.tests || reference.tests !== original.tests) {
    fail(`reference must pass all ${original.tests} tests\n${reference.detail}`)
  }
  process.stdout.write(`ok ${id}: original failed ${original.failed}/${original.tests}, reference passed ${reference.passed}/${reference.tests}\n`)
  return reference.passed
}

export async function checkFixtures(cases, { keep = false } = {}) {
  const fixtures = cases.filter(item => item.fixtureDir && item.testArgs)
  for (const item of fixtures) {
    if (item.solutions && !existsSync(path.join(root, 'test/solutions', item.id + '.js'))) {
      fail(`missing test/solutions/${item.id}.js. Reference solutions are excluded from the npm package. Run this check from a source checkout.`)
    }
  }
  await fs.mkdir(tempRoot, { recursive: true })
  const work = await fs.mkdtemp(path.join(tempRoot, 'run-'))
  let passed = 0
  try {
    for (const [index, item] of fixtures.entries()) {
      try {
        passed += await runFixture(item, path.join(work, String(index)))
      } catch (error) {
        fail(`${item.id}: ${error.message}`)
      }
    }
  } finally {
    if (keep) process.stdout.write(`kept temporary fixtures at ${work}\n`)
    else await fs.rm(work, { recursive: true, force: true, maxRetries: 3 })
  }
  return { fixtures: fixtures.length, references: fixtures.filter(item => item.solutions).length, passed }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2)
    const name = args.find(arg => !arg.startsWith('--')) ?? 'suite.yml'
    const { cases, checks } = inspectSuite(name, { solutions: args.includes('--solutions') })
    if (args.includes('--run')) await checkFixtures(cases, { keep: args.includes('--keep') })
    process.stdout.write(`ok ${cases.length} cases, ${checks} checks\n`)
  } catch (error) {
    process.stderr.write(`error: ${error.message}\n`)
    process.exitCode = 1
  }
}
