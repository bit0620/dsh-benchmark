import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { planSuite } from '../src/suites.mjs'
import { verifyProvenance } from '../scripts/provenance.mjs'

test('provenance recomputes suite and inputs hashes and flags tampering', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'provenance-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true, maxRetries: 3 }))
  const fixtureDir = path.join(dir, 'f')
  await fs.mkdir(fixtureDir)
  const suitePath = path.join(dir, 'suite.yml')
  const writeSuite = text => fs.writeFile(suitePath, text)
  await writeSuite('name: mini\ncases:\n  - id: a\n    fixture: ./f\n')
  await fs.writeFile(path.join(fixtureDir, 'input.txt'), 'hello')
  const plan = await planSuite(suitePath, dir, null)
  const report = () => ({
    benchmark: 'dsh-benchmark', version: '0.6.0', suite: 'suite.yml',
    suiteSha256: plan.hash, inputsSha256: plan.inputsHash, repeat: 1, caseIds: null,
    rows: [{ model: 'm', profile: 'headless', envKeys: [] }],
  })
  // Clean report -> all checks match.
  const clean = await verifyProvenance(report(), { suiteFile: suitePath })
  assert.equal(clean.ok, true)
  assert.ok(clean.checks.every(check => check.status === 'match'))
  // Tampered recorded suite hash -> mismatch.
  const badSuite = await verifyProvenance({ ...report(), suiteSha256: 'tampered' }, { suiteFile: suitePath })
  assert.equal(badSuite.ok, false)
  assert.equal(badSuite.checks.find(check => check.kind === 'suite').status, 'mismatch')
  // One byte changed in a fixture -> inputs mismatch.
  await fs.writeFile(path.join(fixtureDir, 'input.txt'), 'hello!')
  const staleInputs = await verifyProvenance(report(), { suiteFile: suitePath })
  assert.equal(staleInputs.ok, false)
  assert.equal(staleInputs.checks.find(check => check.kind === 'inputs').status, 'mismatch')
  // Restore fixture, then change the suite text -> suite mismatch.
  await fs.writeFile(path.join(fixtureDir, 'input.txt'), 'hello')
  await writeSuite('name: mini2\ncases:\n  - id: a\n    fixture: ./f\n')
  const changedSuite = await verifyProvenance(report(), { suiteFile: suitePath })
  assert.equal(changedSuite.ok, false)
  assert.equal(changedSuite.checks.find(check => check.kind === 'suite').status, 'mismatch')
})

test('provenance checks recorded overrides against a models reference', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'provenance-models-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true, maxRetries: 3 }))
  const fixtureDir = path.join(dir, 'f')
  await fs.mkdir(fixtureDir)
  const suitePath = path.join(dir, 'suite.yml')
  await fs.writeFile(suitePath, 'name: mini\ncases:\n  - id: a\n    fixture: ./f\n')
  await fs.writeFile(path.join(fixtureDir, 'input.txt'), 'hello')
  const plan = await planSuite(suitePath, dir, null)
  const modelsPath = path.join(dir, 'models.json')
  await fs.writeFile(modelsPath, JSON.stringify([{ name: 'm', profile: 'headless' }]))
  const base = {
    suite: 'suite.yml', suiteSha256: plan.hash, inputsSha256: plan.inputsHash,
    repeat: 1, caseIds: null, rows: [{ model: 'm', profile: 'headless', envKeys: [] }],
  }
  const ok = await verifyProvenance(base, { suiteFile: suitePath, modelsFile: modelsPath })
  assert.equal(ok.ok, true)
  const tampered = await verifyProvenance(
    { ...base, rows: [{ model: 'm', profile: 'changed', envKeys: [] }] },
    { suiteFile: suitePath, modelsFile: modelsPath },
  )
  assert.equal(tampered.ok, false)
  assert.ok(tampered.checks.some(check => check.kind === 'model:m' && check.status === 'mismatch'))
})
