#!/usr/bin/env node
import { randomUUID } from 'node:crypto'
import { rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { reviewRun, verifyProbes } from '../src/holdout.mjs'

async function main(args) {
  const diagnoseTimeouts = args.includes('--diagnose-timeouts')
  const [file, directory = 'holdout', ...rest] = args.filter(arg => arg !== '--diagnose-timeouts')
  if (!file || rest.length || (file === '--verify' ? diagnoseTimeouts : !file.endsWith('.json'))) {
    throw new Error('usage: node scripts/holdout.mjs <--verify|results.json> [private-test-directory] [--diagnose-timeouts]')
  }
  if (file === '--verify') {
    const { cases, tests, sha256 } = await verifyProbes(directory)
    console.log('Private checks: ' + cases + ' originals rejected, ' + cases +
      ' references passed (' + tests + ' tests). SHA-256 ' + sha256)
    return
  }
  const target = path.join(path.dirname(path.resolve(file)), 'holdout.json')
  if (path.resolve(file) === target) throw new Error('pass the public results.json as input')
  const result = await reviewRun(file, directory, { diagnoseTimeouts })
  const temp = target + '.' + randomUUID()
  await writeFile(temp, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  try {
    await rename(temp, target)
  } catch (error) {
    await unlink(temp)
    throw error
  }
  for (const row of result.rows) {
    if (row.excluded) {
      console.log(row.model + ': excluded (incomplete public run)')
      continue
    }
    if (!row.submissionHashesVerified) console.warn('No original submission hashes. Review uses current workspace copies.')
    console.log(row.model + ': ' + row.publicPassed + '/' + row.total + ' public; ' +
      (row.passed === null ? 'unresolved' : row.passed + '/' + row.total + ' combined') +
      ', ' + row.tested + ' tasks rechecked')
    if (row.failed.length) console.log('  Additional failures: ' + row.failed.join(', '))
    if (row.unresolved.length) console.log('  Pending: ' + row.unresolved.join(', '))
    for (const c of row.cases) {
      for (const a of c.attempts.filter(a => a.diagnostic)) {
        const d = a.diagnostic
        console.log('  ' + c.id + ' #' + a.attempt + ' timeout retained; diagnostic ' +
          (d.unavailable ? 'unavailable' : d.public.status + ' public, ' + d.private.status + ' private'))
      }
    }
  }
  console.log('Saved ' + target)
  if (result.rows.some(r => r.excluded || r.unresolved.length)) process.exitCode = 2
  else if (result.rows.some(r => r.failed.length)) process.exitCode = 1
}

main(process.argv.slice(2)).catch(error => {
  console.error('holdout: ' + error.message)
  process.exitCode = 2
})
