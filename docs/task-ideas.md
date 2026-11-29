# Task ideas for v0.2 / v0.2 任务方向

These are proposals, not committed tasks. Open an issue before building one.

## AI infrastructure

**`token-budget-router`** — implement a deterministic routing policy across two mock providers: choose the cheapest model that satisfies a token budget and deadline, fall back on provider failure, and emit a decision record. Tests pin policy edges (empty request, over-budget, equal cost, retry) without network.

**`usage-rollup`** — read a JSONL event stream, aggregate input/output/cache tokens per session and model, and write a stable report. Catches double-counting, missing events, and order dependence.

## Finance

**`mock-brain-settings`** — given a mock dataset/field catalog, choose region, universe, delay, neutralization, and decay; emit a canonical settings JSON. Tests pin validation errors and deterministic defaults. No real BRAIN API.

**`alpha-expression-repair`** — fix a malformed fast-expression using the provided operator catalog; tests check exact output and that invalid fields are rejected.

## DSH plugin development

**`plugin-tool-wordcount`** — already shipped as the first tool-contract task.

**`plugin-mcp-bridge`** — a fixture MCP server over stdio plus a bundle that mounts it; tests call the registered tool through the bridge and check a startup failure is reported. Requires a deterministic local MCP stub.

## Long horizon

**`feature-cli-tags`** — shipped in `suite-long.yml`: one prompt, several files, tag parsing/filtering and a `done` command with persistence. Budget 10 minutes; checks pin the test file and run the real CLI. This is the first long-horizon pack; split further multi-file ideas into their own `suite-*.yml` files.

## Rules

- Deterministic checks decide pass/fail; no judge.
- A bad solution must fail a named check.
- No network dependency; no credentials; no personal paths.
- Pin test/input files with `file_sha256`.
- Keep a fixture under ~100 files and the run under ten minutes unless it is explicitly a long-horizon pack.