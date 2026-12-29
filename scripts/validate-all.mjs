#!/usr/bin/env node
// Static checks work in both the installed package and a checkout. The
// reference pass uses test/solutions, deliberately excluded from npm.
import { fileURLToPath } from 'node:url'
import { packs, planSuite } from '../src/suites.mjs'
import { checkFixtures, inspectSuite } from './validate-suite.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const withSolutions = new Set(['suite-bugs.yml', 'suite-data.yml', 'suite-tools.yml'])

async function validateAll(args) {
  if (args.some(arg => arg !== '--run' && arg !== '--keep')) {
    throw new Error('usage: node scripts/validate-all.mjs [--run] [--keep]')
  }
  const cases = []
  let checks = 0
  for (const name of packs) {
    const pack = inspectSuite(name, { solutions: withSolutions.has(name) })
    cases.push(...pack.cases)
    checks += pack.checks
    process.stdout.write(`ok ${name}: ${pack.cases.length} cases, ${pack.checks} checks\n`)
  }

  // Use the same all-pack path as the CLI to reject duplicate IDs across
  // files, incompatible settings, missing inputs and unsupported file types.
  const { selected } = await planSuite('all', root)
  const references = cases.filter(item => item.solutions).length
  if (selected.length !== 50 || references !== 35) {
    throw new Error(`expected 50 cases and 35 reference tasks, found ${selected.length} and ${references}`)
  }
  if (args.includes('--run')) {
    const result = await checkFixtures(cases, { keep: args.includes('--keep') })
    process.stdout.write(`ok ${result.fixtures} failing originals, ${result.references} reference fixes, ${result.passed} reference tests passed\n`)
  }
  process.stdout.write(`ok ${packs.length} suites, ${cases.length} cases, ${checks} checks\n`)
}

try {
  await validateAll(process.argv.slice(2))
} catch (error) {
  process.stderr.write(`error: ${error.message}\n`)
  process.exitCode = 1
}
