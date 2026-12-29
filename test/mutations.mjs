#!/usr/bin/env node
// Isolated, offline checks of the visible grading tests. Each variant changes
// one fragment of a passing reference. Crashes never count as detections.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspectSuite } from '../scripts/validate-suite.mjs'
import { catalog } from './mutations/catalog.mjs'

function check(item, source, expectedTests) {
  const cwd = mkdtempSync(join(tmpdir(), 'dsh-mutant-'))
  try {
    mkdirSync(join(cwd, 'src'))
    mkdirSync(join(cwd, 'test'))
    // The tools pack uses Node's default test discovery.
    const testFiles = item.testArgs.length ? item.testArgs : ['test/index.test.js']
    for (const file of ['package.json', ...testFiles]) {
      copyFileSync(join(item.fixtureDir, file), join(cwd, file))
    }
    writeFileSync(join(cwd, 'src/index.js'), source)
    const env = { ...process.env }
    delete env.NODE_TEST_CONTEXT
    const child = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...item.testArgs], {
      cwd, env, encoding: 'utf8', windowsHide: true, timeout: 30000, killSignal: 'SIGKILL',
    })
    if (child.error) throw child.error
    const { stdout, stderr, status, signal } = child
    const count = key => Number(stdout.match(new RegExp('^# ' + key + ' (\\d+)', 'm'))?.[1])
    const tests = count('tests')
    const failed = count('fail')
    const assertions = stdout.match(/^\s+code: ['"]?ERR_ASSERTION['"]?\s*$/gm)?.length ?? 0
    if (signal || !tests || count('pass') + failed !== tests || count('todo') || count('skipped') ||
        status !== (failed ? 1 : 0) || assertions !== failed ||
        (expectedTests !== undefined && tests !== expectedTests)) {
      throw new Error(item.id + ': invalid test run (exit ' + status + ', signal ' + signal + ')\n' +
        (stderr || stdout).slice(0, 800))
    }
    return { tests, failed }
  } finally {
    rmSync(cwd, { recursive: true, force: true, maxRetries: 3 })
  }
}

function run() {
  const cases = ['suite-bugs.yml', 'suite-data.yml', 'suite-tools.yml']
    .flatMap(name => inspectSuite(name, { solutions: true }).cases)
  assert.deepEqual(new Set(catalog.map(([id]) => id)), new Set(cases.map(item => item.id)),
    'each reference task needs a mutation')
  let detected = 0
  let missed = 0
  let referenceTests = 0
  for (const item of cases) {
    const id = item.id
    const source = readFileSync(new URL('./solutions/' + id + '.js', import.meta.url), 'utf8')
    const reference = check(item, source)
    assert.equal(reference.failed, 0, id + ': reference solution failed')
    referenceTests += reference.tests
    const seen = new Set()
    for (const [target, defect, before, after] of catalog) {
      if (target !== id) continue
      const label = id + ' / ' + defect
      assert.ok(before && source.split(before).length === 2, label + ': missing or ambiguous fragment')
      const mutant = source.replace(before, () => after)
      assert.ok(mutant !== source && !seen.has(mutant), label + ': unchanged or duplicate mutant')
      seen.add(mutant)
      let result
      try {
        result = check(item, mutant, reference.tests)
      } catch (error) {
        throw new Error(label + ': ' + error.message)
      }
      if (result.failed) detected++
      else missed++
      console.log((result.failed ? 'detected ' : 'MISSED ') + label +
        ' (' + result.failed + '/' + result.tests + ' subtests failed)')
    }
  }
  console.log('References: ' + cases.length + ' tasks, ' + referenceTests + ' subtests passed')
  console.log('Mutations detected: ' + detected + '/' + catalog.length + ', missed: ' + missed)
  if (missed) process.exitCode = 1
}

try {
  run()
} catch (error) {
  console.error('Mutation check invalid: ' + error.message)
  process.exitCode = 2
}
