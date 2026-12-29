// Offline positive controls for the original packs. These are reviewed
// output files from the first passing ds attempts, stored as inert text.
// The tests, original data, model traces and local run metadata stay out.
// Starter 20261129112116, long 20261129190019, hard 20261201180311.
// Plain fixture copies serve as negative controls, including the empty
// plugin workspace and the access.log directory without a report.
import { copyFile, lstat, mkdir, realpath } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const outputs = {
  'fix-broken-tests': ['src/slugify.js'],
  'scaffold-plugin-bundle': ['dsh-hello-plugin/package.json', 'dsh-hello-plugin/cordis.patch.yml', 'dsh-hello-plugin/index.js'],
  'plugin-tool-wordcount': ['dsh-wordcount-plugin/package.json', 'dsh-wordcount-plugin/cordis.patch.yml', 'dsh-wordcount-plugin/index.js'],
  'extract-log-report': ['report.json'],
  'retry-client': ['src/retry.js'],
  'deep-merge': ['src/merge.js'],
  'map-limit': ['src/map-limit.js'],
  'idempotent-migration': ['src/migrate.js'],
  'feature-cli-tags': ['src/cli.js', 'src/store.js'],
  'token-budget-router': ['src/router.js'],
  'usage-rollup': ['src/rollup.js'],
  'portfolio-rebalance': ['src/rebalance.js'],
  'junit-escape': ['src/junit.js'],
  'mock-brain-settings': ['src/settings.js'],
  'plugin-mcp-bridge': ['src/bridge.js', 'src/plugin.js'],
}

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
