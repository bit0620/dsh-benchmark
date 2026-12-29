// Offline positive controls for the original packs. These are reviewed
// output files from the first passing ds attempts, stored as inert text.
// The tests, original data, model traces and local run metadata stay out.
// Starter 20261129112116, long 20261129190019, hard 20261201180311.
// Plain fixture copies serve as negative controls, including the empty
// plugin workspace and the access.log directory without a report.
import { outputs } from '../src/submissions.mjs'
import { copyFile, lstat, mkdir, realpath } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))

// The caller supplies an existing, disposable work directory prepared by
// the runner. Never follow an output symlink or write into source fixtures.
export async function applyLegacyAnswer(id, workDir) {
  if (typeof id !== 'string' || !Object.hasOwn(outputs, id)) {
    throw new Error('unknown legacy case')
  }
  const dir = await realpath(workDir)
  const repo = await realpath(root)
  const relative = path.relative(repo, dir)
  if (!relative || ['fixtures', 'test', '.git'].includes(relative.split(path.sep)[0])) {
    throw new Error('expected a disposable work directory')
  }
  for (const name of outputs[id]) {
    const target = path.join(dir, name)
    const parent = path.dirname(target)
    await mkdir(parent, { recursive: true })
    if (await realpath(parent) !== parent) throw new Error('unexpected output directory link')
    const existing = await lstat(target).catch(error => {
      if (error.code !== 'ENOENT') throw error
      return null
    })
    if (existing && (!existing.isFile() || existing.nlink > 1)) {
      throw new Error('expected a regular, unlinked output file')
    }
    const source = new URL(`./legacy-answers/${id}/${path.basename(name)}.txt`, import.meta.url)
    await copyFile(source, target)
  }
}
