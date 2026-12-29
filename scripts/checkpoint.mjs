#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { runCheckpoint } from '../src/checkpoint.mjs'

const controller = new AbortController()
process.once('SIGINT', () => controller.abort(new Error('interrupted')))
process.once('SIGTERM', () => controller.abort(new Error('terminated')))

try {
  const { values } = parseArgs({
    options: {
      models: { type: 'string' }, dir: { type: 'string' }, suite: { type: 'string' },
      case: { type: 'string' }, repeat: { type: 'string', default: '1' },
      resume: { type: 'boolean' }, 'dry-run': { type: 'boolean' }, help: { type: 'boolean' },
    },
  })
  if (values.help) {
    console.log('node scripts/checkpoint.mjs --models <file> --dir <new directory> [--suite all|file] [--case id,id] [--repeat n] [--resume] [--dry-run]')
  } else {
    if (!/^[1-9]\d*$/.test(values.repeat)) throw new Error('repeat must be a positive integer')
    const summary = await runCheckpoint({
      models: values.models, dir: values.dir, suite: values.suite, repeat: Number(values.repeat),
      caseIds: values.case, dryRun: values['dry-run'], resume: values.resume,
      signal: controller.signal, log: console.log,
    })
    if (!summary.dryRun) {
      console.log(summary.passed + ' passed · ' + summary.failed + ' failed · ' + summary.pending + ' pending')
      if (!summary.complete) {
        console.error('Scheduling stopped. Resolve the service issue, then rerun with --resume.')
        process.exitCode = 2
      }
    }
  }
} catch (error) {
  console.error('checkpoint: ' + error.message)
  process.exitCode = controller.signal.aborted ? 130 : 2
}
