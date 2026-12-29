// Exact output paths for the original task packs. Never copy an entire agent workspace.
export const outputs = {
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
