import { createHash } from 'node:crypto'
import { readFile, writeFile, access, readdir } from 'node:fs/promises'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { parse, stringify } from 'yaml'

export const packs = ['suite.yml', 'suite-long.yml', 'suite-hard.yml', 'suite-bugs.yml', 'suite-data.yml', 'suite-tools.yml']
const digest = data => createHash('sha256').update(data).digest('hex')
const load = async file => (await readFile(file, 'utf8')).replace(/\r\n/g, '\n')

export async function planSuite(file, root, filter) {
  const all = file === 'all'
  const sources = all ? packs.map(name => path.join(root, name)) : [file]
  const texts = await Promise.all(sources.map(load))
  const documents = texts.map(text => parse(text))
  const settings = ({ name, description, cases, ...rest }) => rest
  if (documents.some(doc => !Array.isArray(doc?.cases) || !doc.cases.length)) {
    throw new Error('suite must contain a non-empty cases array')
  }
  const common = settings(documents[0])
  const cases = []
  const known = new Set()
  for (const [i, doc] of documents.entries()) {
    if (!isDeepStrictEqual(common, settings(doc))) throw new Error('incompatible pack settings in ' + sources[i])
    for (const test of doc.cases) {
      if (!test || typeof test.id !== 'string' || !/^[a-z0-9][a-z0-9_.-]*$/i.test(test.id) || known.has(test.id)) {
        throw new Error('invalid or duplicate case id: ' + test?.id)
      }
      known.add(test.id)
      const item = { ...test }
      for (const key of ['fixture', 'taskFile']) {
        if (item[key]) {
          item[key] = path.resolve(path.dirname(sources[i]), item[key])
          await access(item[key])
        }
      }
      cases.push(item)
    }
  }
  const ids = filter == null ? [...known] : filter.split(',').map(s => s.trim())
  if (!ids.length || ids.some(id => !known.has(id)) || new Set(ids).size !== ids.length) {
    throw new Error('unknown or repeated case id in ' + filter)
  }
  const selected = cases.filter(item => ids.includes(item.id))
  const suite = { ...documents[0], cases }
  if (all) {
    suite.name = 'dsh-benchmark-all'
    suite.description = 'All six DSH Benchmark packs'
  }
  const hash = digest(all ? JSON.stringify(texts) : texts[0])
  // Include unpinned starter code as well as pinned test files. Never follow links.
  const artifacts = []
  async function collect(id, dir, prefix = '') {
    const entries = await readdir(dir, { withFileTypes: true })
    for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const name = prefix + entry.name
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) await collect(id, full, name + '/')
      else if (entry.isFile()) artifacts.push([id, name, digest(await readFile(full))])
      else throw new Error('unsupported fixture entry in ' + id)
    }
  }
  for (const item of selected) {
    if (item.taskFile) artifacts.push([item.id, '@task', digest(await readFile(item.taskFile))])
    if (item.fixture) await collect(item.id, item.fixture)
  }
  return { suite, hash, inputsHash: digest(JSON.stringify(artifacts)), selected, all }
}

export async function prepareModel(plan, source, model, folder, env) {
  const patch = model.patchPath
  const binary = env.DSH_BIN
  if (!plan.all && !patch && !binary && !model.pricing) return source
  const suite = structuredClone(plan.suite)
  suite.dsh ??= {}
  if (binary && (!suite.dsh.command || suite.dsh.command === 'dsh')) {
    suite.dsh.command = /\.[cm]?js$/i.test(binary) ? [process.execPath, path.resolve(binary)] : binary
  }
  if (patch) suite.dsh.args = [...(suite.dsh.args ?? []), '--patch', patch]
  if (model.pricing) suite.pricing = model.pricing
  const file = path.join(folder, 'effective-suite.yml')
  await writeFile(file, stringify(suite), { flag: 'wx', mode: 0o600 })
  return file
}
