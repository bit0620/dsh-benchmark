// Non-model test adapter. Operates only on fresh work directories created by controls.mjs.
import { copyFile, realpath } from 'node:fs/promises'
import path from 'node:path'
import { applyLegacyAnswer } from './legacy-answers.mjs'

if (process.argv.includes('--version')) {
  console.log('offline-control')
  process.exit(0)
}
for await (const chunk of process.stdin) { /* drain the prompt */ }
const root = await realpath(process.env.BENCH_CONTROL_DIR)
const work = await realpath(process.cwd())
const relative = path.relative(root, work).replaceAll('\\', '/')
const match = /^runs\/\d+\/(untouched|reference)\/cases\/\d+-([a-z0-9-]+)\/attempt-1\/work$/.exec(relative)
if (!match) throw new Error('unexpected offline control workspace')
const [, mode, id] = match
if (mode === 'reference') {
  if (/^(bug|tool|data)-/.test(id)) {
    await copyFile(new URL('./solutions/' + id + '.js', import.meta.url), path.join(work, 'src/index.js'))
  } else {
    await applyLegacyAnswer(id, work)
  }
}
console.log(JSON.stringify({ type: 'final', text: 'offline ' + mode + ' fixture' }))
