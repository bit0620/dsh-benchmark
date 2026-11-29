#!/usr/bin/env node
/**
 * Validate suite.yml against the fixtures it points at.
 *
 * Default mode:
 * - every case id is unique and every declared fixture exists;
 * - every check has the fields dsh-regress requires;
 * - every pinned `file_sha256` matches the fixture file (CRLF is normalized
 *   to LF unless `raw: true`, matching dsh-regress 0.1.6).
 *
 * `--run` also copies each fixture to `.tmp-validate/`, runs `node --test`,
 * and requires the untouched fixture to fail. A task whose tests already pass
 * cannot discriminate between a correct and a lazy attempt.
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const runFixtures = args.includes('--run')
const keep = args.includes('--keep')
const suiteArg = args.find(arg => !arg.startsWith('--')) ?? 'suite.yml'
const suitePath = path.resolve(root, suiteArg)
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

const errors = []
const warnings = []

function fail(message) {
  errors.push(message)
}

function warn(message) {
  warnings.push(message)
}

function resolveInside(base, relative, label) {
  const target = path.resolve(base, relative)
  if (target !== base && !target.startsWith(base + path.sep)) {
    fail(`${label}: path escapes the fixture directory: ${relative}`)
    return null
  }
  return target
}

function digest(content, raw) {
  const bytes = raw === true
    ? content
    : Buffer.from(content.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')
  return createHash('sha256').update(bytes).digest('hex')
}

async function loadSuite() {
  if (!existsSync(suitePath)) {
    fail(`suite not found: ${suitePath}`)
    return null
  }
  const text = await fs.readFile(suitePath, 'utf8')
  try {
    return parseYaml(text)
  } catch (error) {
    fail(`suite is not valid YAML: ${error.message}`)
    return null
  }
}

function validateCase(testCase, index, fixtureCache) {
  const label = `case[${index}]${testCase?.id ? ` (${testCase.id})` : ''}`
  if (!testCase || typeof testCase !== 'object') {
    fail(`${label}: not an object`)
    return
  }
  if (typeof testCase.id !== 'string' || testCase.id.trim() === '') {
    fail(`${label}: missing string id`)
  }
  if (typeof testCase.task !== 'string' || testCase.task.trim() === '') {
    fail(`${label}: missing task prompt`)
  }
  if (testCase.timeoutMs !== undefined && (!Number.isInteger(testCase.timeoutMs) || testCase.timeoutMs <= 0)) {
    warn(`${label}: timeoutMs should be a positive integer`)
  }
  if (testCase.tags !== undefined && (!Array.isArray(testCase.tags) || testCase.tags.some(tag => typeof tag !== 'string'))) {
    warn(`${label}: tags should be an array of strings`)
  }
  if (!Array.isArray(testCase.checks) || testCase.checks.length === 0) {
    fail(`${label}: checks must be a non-empty array`)
    return
  }

  let fixtureDir = null
  if (testCase.fixture !== undefined) {
    if (typeof testCase.fixture !== 'string' || testCase.fixture.trim() === '') {
      fail(`${label}: fixture must be a non-empty string`)
    } else {
      fixtureDir = resolveInside(root, testCase.fixture, label)
      if (fixtureDir && !existsSync(fixtureDir)) {
        fail(`${label}: fixture directory does not exist: ${testCase.fixture}`)
        fixtureDir = null
      } else if (fixtureDir) {
        fixtureCache.set(testCase.id, fixtureDir)
      }
    }
  }

  const pinnedPaths = new Set(
    testCase.checks
      .filter(check => check?.type === 'file_sha256' && typeof check.path === 'string')
      .map(check => check.path),
  )

  testCase.checks.forEach((check, checkIndex) => {
    const checkLabel = `${label} check[${checkIndex}]`
    if (!check || typeof check !== 'object' || !CHECK_TYPES.has(check.type)) {
      fail(`${checkLabel}: unknown check type ${check?.type}`)
      return
    }
    if (check.type === 'command' && (typeof check.run !== 'string' || check.run.trim() === '')) {
      fail(`${checkLabel}: command check needs a run string`)
    }
    if (check.type === 'file_sha256') {
      if (typeof check.path !== 'string' || check.path.trim() === '') {
        fail(`${checkLabel}: file_sha256 needs a path`)
      }
      if (typeof check.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(check.sha256)) {
        fail(`${checkLabel}: sha256 must be 64 lowercase hex characters`)
      }
      if (!fixtureDir) return
      const filePath = resolveInside(fixtureDir, check.path, checkLabel)
      if (!filePath) return
      if (!existsSync(filePath)) {
        fail(`${checkLabel}: pinned file does not exist in fixture: ${check.path}`)
        return
      }
      const content = checkContent(filePath, checkLabel)
      if (!content) return
      const actual = digest(content, check.raw)
      if (actual !== check.sha256) {
        fail(`${checkLabel}: sha256 mismatch for ${check.path}: expected ${check.sha256}, actual ${actual}`)
      }
    }
    if (['file_exists', 'file_contains', 'file_not_contains', 'file_matches'].includes(check.type)) {
      if (typeof check.path !== 'string' || check.path.trim() === '') {
        fail(`${checkLabel}: ${check.type} needs a path`)
        return
      }
      if (!fixtureDir) return
      // The agent may create this file, so only check that the path stays
      // inside the fixture. `file_sha256` is the pin that must already exist.
      resolveInside(fixtureDir, check.path, checkLabel)
    }
    if (check.type === 'file_contains' && typeof check.text !== 'string') {
      fail(`${checkLabel}: file_contains needs text`)
    }
    if (
      check.type === 'file_contains' &&
      typeof check.text === 'string' &&
      fixtureDir &&
      pinnedPaths.has(check.path)
    ) {
      const target = resolveInside(fixtureDir, check.path, checkLabel)
      if (target && existsSync(target)) {
        const content = checkContent(target, checkLabel)
        if (content && !content.toString('utf8').includes(check.text)) {
          fail(`${checkLabel}: file_contains text is missing from the pinned fixture file; the check can never pass`)
        }
      }
    }
    if (check.type === 'file_not_contains' && typeof check.text !== 'string') {
      fail(`${checkLabel}: file_not_contains needs text`)
    }
    if (
      check.type === 'file_not_contains' &&
      typeof check.text === 'string' &&
      fixtureDir &&
      pinnedPaths.has(check.path)
    ) {
      const target = resolveInside(fixtureDir, check.path, checkLabel)
      if (target && existsSync(target)) {
        const content = checkContent(target, checkLabel)
        if (content && content.toString('utf8').includes(check.text)) {
          fail(`${checkLabel}: file_not_contains text already appears in the pinned fixture file; the check can never pass`)
        }
      }
    }
    if (check.type === 'file_matches' && typeof check.pattern !== 'string') {
      fail(`${checkLabel}: file_matches needs pattern`)
    }
    if (check.type === 'json') {
      if (typeof check.path !== 'string') fail(`${checkLabel}: json needs a path`)
      if (typeof check.pathExpr !== 'string') fail(`${checkLabel}: json needs pathExpr`)
    }
    if (check.type === 'regex' && typeof check.pattern !== 'string') {
      fail(`${checkLabel}: regex needs pattern`)
    }
  })
}

function checkContent(filePath, label) {
  try {
    return readFileSync(filePath)
  } catch (error) {
    fail(`${label}: cannot read ${filePath}: ${error.message}`)
    return null
  }
}

async function main() {
  const suite = await loadSuite()
  if (!suite) {
    for (const warning of warnings) process.stdout.write(`warn: ${warning}\n`)
    for (const error of errors) process.stderr.write(`error: ${error}\n`)
    process.exitCode = 1
    return
  }
  if (!Array.isArray(suite.cases) || suite.cases.length === 0) {
    fail('suite.cases must be a non-empty array')
    return
  }
  if (suite.dsh && suite.dsh.timeoutMs !== undefined && (!Number.isInteger(suite.dsh.timeoutMs) || suite.dsh.timeoutMs <= 0)) {
    warn('suite.dsh.timeoutMs should be a positive integer')
  }

  const seen = new Set()
  const fixtureCache = new Map()
  suite.cases.forEach((testCase, index) => {
    if (testCase?.id) {
      if (seen.has(testCase.id)) fail(`duplicate case id: ${testCase.id}`)
      seen.add(testCase.id)
    }
    validateCase(testCase, index, fixtureCache)
  })

  if (runFixtures && errors.length === 0) {
    await fs.rm(tempRoot, { recursive: true, force: true })
    for (const [caseId, fixtureDir] of fixtureCache) {
      const testCase = suite.cases.find(item => item.id === caseId)
      const hasTestCheck = testCase.checks.some(check =>
        check.type === 'command' && typeof check.run === 'string' && check.run.includes('node --test'))
      if (!hasTestCheck) continue
      const target = path.join(tempRoot, caseId)
      await fs.cp(fixtureDir, target, { recursive: true })
      const result = await runNodeTest(target)
      if (result.exitCode === 0) {
        fail(`${caseId}: fixture tests already pass; the task cannot discriminate`)
      } else if (result.timedOut) {
        fail(`${caseId}: fixture test run timed out`)
      } else {
        process.stdout.write(`ok ${caseId}: fixture fails as expected (exit ${result.exitCode})\n`)
      }
    }
    if (!keep) await fs.rm(tempRoot, { recursive: true, force: true })
  }

  for (const warning of warnings) process.stdout.write(`warn: ${warning}\n`)
  if (errors.length > 0) {
    for (const error of errors) process.stderr.write(`error: ${error}\n`)
    process.exitCode = 1
    return
  }
  process.stdout.write(`ok ${suite.cases.length} cases, ${suite.cases.reduce((sum, item) => sum + item.checks.length, 0)} checks\n`)
}

function runNodeTest(cwd) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, ['--test'], {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    let stdout = ''
    let stderr = ''
    let settled = false
    const timer = setTimeout(() => {
      if (!settled) {
        child.kill('SIGKILL')
        settled = true
        resolve({ exitCode: null, timedOut: true, stdout, stderr })
      }
    }, 120_000)
    child.stdout.on('data', chunk => { stdout += chunk.toString('utf8') })
    child.stderr.on('data', chunk => { stderr += chunk.toString('utf8') })
    child.on('error', error => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ exitCode: null, timedOut: false, stdout, stderr: stderr + error.message })
    })
    child.on('close', code => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ exitCode: code, timedOut: false, stdout, stderr })
    })
  })
}

await main()