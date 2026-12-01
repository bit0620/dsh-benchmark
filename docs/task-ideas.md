# Task ideas for v0.2 / v0.2 任务方向

These are proposals, not committed tasks. Open an issue before building one.

## AI infrastructure

**`token-budget-router`** — shipped in `suite-long.yml`: choose the cheapest available model that fits the context and token request, with deterministic tie-breaking and a no-candidate error. Further provider-failure/fallback variants can be a separate pack.

**`usage-rollup`** — shipped in `suite-hard.yml`: read a JSONL event stream, validate fields, deduplicate by event id, aggregate input/output/cache tokens per session and model, and produce a stable report. Catches double-counting, missing events, mutation, and order dependence.

## Evaluation

**`junit-escape`** — shipped in `suite-hard.yml`: render a deterministic JUnit XML report with exact element layout, attribute/text escaping and invalid-control-character replacement. Mirrors a real report-writer bug class.

## Finance

**`portfolio-rebalance`** — shipped in `suite-hard.yml`: integer-cent targets, floor share sizing, sell-funded buys, sorted orders, and explicit validation errors. No network or market data.

**`mock-brain-settings`** — shipped in `suite-hard.yml` as the 14th task: given a mock dataset/field catalog, choose region, universe, delay, neutralization, and decay; emit canonical settings JSON. Tests pin validation errors and deterministic defaults. No real BRAIN API.

**`alpha-expression-repair`** — fix a malformed fast-expression using the provided operator catalog; tests check exact output and that invalid fields are rejected.

## DSH plugin development

**`plugin-tool-wordcount`** — already shipped as the first tool-contract task.

**`plugin-mcp-bridge`** — shipped in `suite-hard.yml` as the 15th task: a deterministic MCP-like server over stdio plus a plugin that mounts it; tests call the registered tool through the bridge and check JSON-RPC errors, timeouts and startup failures. No network or credentials.

## Long horizon

**`feature-cli-tags`** — shipped in `suite-long.yml`: one prompt, several files, tag parsing/filtering and a `done` command with persistence. Budget 10 minutes; checks pin the test file and run the real CLI. This is the first long-horizon pack; split further multi-file ideas into their own `suite-*.yml` files.

## Budget review

**`deep-merge` / `map-limit` at 240s** — the focused repeat-5 run showed deep-merge passing 2/5 for ds with three 240s timeouts, and map-limit passing at ~190s. A future pack could use a 300s budget for these cases and be compared under its own suite SHA; do not silently raise the current starter budgets.

## Rules

- Deterministic checks decide pass/fail; no judge.
- A bad solution must fail a named check.
- No network dependency; no credentials; no personal paths.
- Pin test/input files with `file_sha256`.
- Keep a fixture under ~100 files and the run under ten minutes unless it is explicitly a long-horizon pack.