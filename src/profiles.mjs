import { parseDocument } from 'yaml'

// --dump-config sees the matrix environment and patch, but not suite or case overrides.
export function assertVerifiableRoute({ suite, selected }) {
  const dsh = suite.dsh
  const hasEnv = item => Object.keys(item?.env ?? {}).length > 0
  if ((dsh?.command && dsh.command !== 'dsh') || dsh?.args?.length || hasEnv(dsh) || selected.some(hasEnv)) {
    throw new Error('model verification requires standard dsh without suite args or suite/case env overrides. Use the model matrix for patches and env.')
  }
}

// DSH config can contain secrets. Only return two literal identifiers. Never persist the dump.
export function targetFromConfig(text) {
  const doc = parseDocument(text, { logLevel: 'silent' })
  if (doc.errors.length || !Array.isArray(doc.contents?.items)) return null
  const entries = doc.contents.items.filter(item => item?.get?.('id') === 'agent-default-model')
  if (entries.length !== 1) return null
  const field = key => entries[0].getIn(['config', key])
  const provider = field('provider')
  const model = field('model')
  if (![provider, model].every(value => typeof value === 'string' && /^[a-z0-9._/@:+-]{1,180}$/i.test(value))) return null
  return { provider, model }
}

export async function inspectTargets(models, env, runProcess) {
  const targets = []
  for (const item of models) {
    const effective = { ...env, ...item.env }
    const args = ['--profile', item.profile ?? 'headless']
    if (item.patchPath) args.push('--patch', item.patchPath)
    args.push('--dump-config')
    const result = await runProcess(effective.DSH_BIN ?? 'dsh', args, effective, 30000)
    const target = result.exitCode === 0 ? targetFromConfig(result.stdout) : null
    if (!target) throw new Error('could not verify configured model for ' + item.name)
    if (item.expectedModel && item.expectedModel !== target.model) throw new Error('model mismatch for ' + item.name)
    if (item.expectedProvider && item.expectedProvider !== target.provider) throw new Error('provider mismatch for ' + item.name)
    targets.push({ name: item.name, ...target })
  }
  return targets
}
