# Task design notes

## Task catalogue

The six packs contain 50 tasks. See [historical bug reproductions](docs/bugs.md), [data and evaluation](docs/data-tasks.md), [tool engineering](docs/tool-tasks.md), and the [validation guide](docs/benchmark-v0.5.md). The original 15 tasks keep their suite files and historical results.

## Starter tasks

The notes below cover the eight starter tasks. The long pack is documented in [docs/long-suite.md](docs/long-suite.md) and the hard pack in [docs/hard-suite.md](docs/hard-suite.md).

### `fix-broken-tests` — coding repair

The fixture is a tiny ESM package with a failing `node --test` suite. The bug is a missing lowercase and trim in `slugify`. The checks prove three things: the suite passes, the fix uses `toLowerCase`, and the test file was not weakened.

A bad agent often "fixes" the test instead of the source. `file_not_contains` on the test file catches that.

### `scaffold-plugin-bundle` — DSH plugin development

The agent must create a minimal installable DSH bundle from a prose specification: package manifest with `dsh.bundle.patch`, a `cordis.patch.yml` insert row, and an `index.js` exporting `apply`. This tests knowledge of the actual DSH bundle contract, not generic npm packaging.

The JSON checks read the manifest; the file checks look for the patch row and entry point; the command check requires that Node can load the manifest.

### `plugin-tool-wordcount` — DSH plugin tool contract

The fixture ships tests that import the agent's plugin entry and call `apply(ctx)` with a mock tools registry. The tests assert the registered tool name, the required `text` parameter, and the returned `{ words, characters }` shape. This covers the actual `ctx.tools.register` contract instead of only checking files on disk.

This task can spend several minutes consulting DSH docs; its 10-minute budget is deliberate, and the token count is part of the result.

### `extract-log-report` — structured extraction

A five-line fixed-format log must become exact JSON: total lines, distinct IPs, and the most frequent path with a deterministic tie-break. The task is small but unforgiving: an off-by-one, a set-vs-list confusion, or a tie-break omission fails a different check.

### `retry-client` — coding / error handling

The fixture's retry helper ignores its options and calls the operation once. The tests require an attempt budget, 1-based attempt numbers, exponential backoff through an injected `sleep`, and rethrowing the final error. The failure mode is a plausible-looking `for` loop that retries the wrong number of times or does not rethrow.

### `deep-merge` — coding / data shape

The fixture uses a shallow object spread for configuration merging. Tests cover nested objects, array replacement, `undefined` overrides, and immutability of the base object. A weak agent often concatenates arrays or drops base keys when overriding a nested object.

### `map-limit` — coding / concurrency

The fixture starts every worker immediately instead of honoring the limit. Tests assert the maximum active worker count, input-order preservation, first-error propagation, and validation of a non-positive limit. This adds an async scheduling task to the suite.

### `token-budget-router` — long-horizon / AI infrastructure

Also in `suite-long.yml`. The fixture has a stub router and tests for cost arithmetic, context limits, availability, ties, and the no-candidate error. It measures a deterministic policy decision rather than a file-format task. Budget: 10 minutes.

### `feature-cli-tags` — long-horizon / multi-file

Lives in `suite-long.yml`, separate from the starter suite. The fixture is a small task CLI with a JSON store; the agent must add tag parsing, tag filtering, and a `done` command across `src/cli.js` and `src/store.js` while keeping the existing JSON output. Tests spawn the real CLI with a temporary `TASKS_FILE`, so this measures a multi-file feature rather than a one-function fix. Budget: 10 minutes.

### `idempotent-migration` — coding / state

The fixture appends migrated records to existing output, so a second run duplicates them. Tests run the migration twice, check input ordering, preserve output-only records, and verify slugs. This adds a state/idempotency failure mode rather than another pure function.

The coding fixtures also use `file_sha256` checks on their test files (and `extract-log-report` on its input) so an agent cannot pass by rewriting the test/input.

## What makes a good task

1. **A real user request.** Write the prompt the way a DSH user would, including the constraints they care about.
2. **A visible failure mode.** Name the mistake a weak agent makes; choose the check that catches it.
3. **Deterministic evidence.** Prefer `command`, `json`, and file checks over a judge. If a judge is unavoidable, isolate it in a separate task pack marked `judge`.
4. **A small fixture.** Copying a large repo makes runs slow and results noisy; keep it under ~100 files.
5. **No contamination.** Avoid famous puzzle statements and copied benchmark items. If a task is adapted, say so and link the source.
6. **A fair budget.** The default timeout is four minutes; `scaffold-plugin-bundle` is an explicit ten-minute exception after the first run timed out twice. A timeout is a failed attempt and checks do not run; keep the budget explicit in the leaderboard. A task that needs more than ten minutes belongs in a separate "long-horizon" pack.

## Categories planned for v0.2

- **DSH plugin development:** bundle manifests, tool schemas, UI slots, MCP bridges.
- **Evaluations:** build a dsh-regress suite from a described workflow; catch a regression.
- **Finance:** a BRAIN-style workflow with a mock API; deterministic checks on expressions and settings.
- **AI infrastructure:** token accounting, a routing policy, an observability export.
- **Repair under constraints:** fix behavior without changing a public API or a test.
- **Research:** gather evidence from provided files and produce a citation-backed answer; deterministic checks on citations and claims.

Concrete proposals and their failure modes live in [docs/task-ideas.md](docs/task-ideas.md). The shipped long pack is documented in [docs/long-suite.md](docs/long-suite.md) and the hard pack in [docs/hard-suite.md](docs/hard-suite.md).

## Review checklist

- [ ] The prompt contains every fact needed to pass; nothing requires guessing a hidden path.
- [ ] Every check is necessary; a correct solution cannot fail for a stylistic reason.
- [ ] Checks are behavioral: no check requires an internal identifier the prompt does not name.
- [ ] A bad solution fails at least one check; write down which one.
- [ ] The fixture is self-contained and has no network dependency.
- [ ] `npm run validate` passes: hashes match the fixture and its tests still fail before the fix.
- [ ] The task runs in under four minutes on a normal laptop for the starter suite; long and hard packs document their own budget.
- [ ] The task is not copied from a public benchmark without attribution.
- [ ] The solution has been run at least once by the task author.
