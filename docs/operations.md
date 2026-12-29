# Operations / 运行守则

This page is for people producing results, not for first-time users. See the README for setup.

## Choosing a pack

- [Six-pack protocol](benchmark-v0.5.md) — check model identities with `npm run models:check` and estimate work with `node run.mjs --suite all --dry-run`.
- `suite-bugs.yml`, `suite-data.yml`, `suite-tools.yml` — reduced real-world failures, data quality and tool implementation tasks.

- `suite.yml` — the 8-task starter pack for a general regression.
- `suite-long.yml` — multi-file work with a 10-minute per-case budget.
- `suite-hard.yml` — exact contracts where one edge case fails the case.

## Before a run

1. `npm run validate` — hashes and fixture failure modes.
2. `node run.mjs --dry-run` — suite path, SHA, models and profiles.
3. Freeze the inputs: do not edit the suite file, `fixtures/`, or the `dsh-regress` code during the run.
4. Check `node run.mjs regress --version`. Both modes use the installed dependency unless you set `DSH_REGRESS_BIN`. The runner records the version per row and sets `dshRegressChanged` if it changes.

## During a run

- The runner writes raw transcripts under `results/runs/<runId>/` (gitignored) and summaries under `results/<runId>/`.
- If a model produces no summary, the row records an error and exit code. Inspect the local run directory for evidence.
- A timeout is a failed attempt; checks do not run and `timeouts` increments.
- The per-model outer timeout is 45 minutes by default; a full repeat-3 8-task run can approach it, so raise it with `--timeout 60` (focused repeats may need 90).
- The runner re-hashes the suite when it finishes; editing the suite mid-run sets `environment.suiteChangedDuringRun` and the row should not be published as a clean run.

## After a run

1. Read `results/<runId>/results.json`; confirm `suiteSha256` and every row's `dshRegress`.
2. Commit only `results/<runId>/results.json` and `leaderboard.md`.
3. Add one section to `LEADERBOARD.md` with the suite SHA and the environment.
4. Do not compare rows from different task counts or different suite hashes.
5. For a focused rerun, use `node run.mjs --case <ids>` (the summary records `caseIds`) or `dsh-regress run ... --case <ids>` (0.1.11+); do not silently change the published suite.
6. Long-horizon runs use `--suite suite-long.yml`; stricter contract runs use `--suite suite-hard.yml`; keep both separate from starter-suite rows.

## Flakiness

Use `--repeat 3` for a flaky check. A case that passes 2/3 is `flaky` and fails the strict gate; report both the pass rate and the flaky count.
