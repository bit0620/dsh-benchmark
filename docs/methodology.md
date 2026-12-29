# Methodology and limitations / 方法与局限

The [0.5.0 protocol](benchmark-v0.5.md) covers six packs, offline controls, comparison requirements and limits of the case-level Wilson intervals. Historical results below refer only to the named packs.

## What is measured

Each case runs a real `dsh --profile <profile> --json` process in a fresh workspace copied from a fixture. Deterministic checks then decide pass/fail: commands, files, JSON values, regexes, and SHA-256 pins. There is no judge in v0.1.

## Gate and scoring

- A case passes only when every check passes; a timeout or aborted attempt fails.
- The gate passes only when every case passes.
- Rows rank by pass rate, then total tokens; wall time and estimated cost are reported separately.
- `requireExitZero: false` means a non-zero headless exit is recorded but does not fail a case whose checks pass. A suite can require it explicitly.

## Repeat and flakiness

`--repeat N` runs each case N times in separate workspaces. A case with some passing and some failing attempts is `flaky`, and the strict gate fails. A timeout is one failed attempt, not a skipped case. See [flakiness.md](flakiness.md).

## Provenance

- `suiteSha256` is the CRLF-normalized hash of the suite file; a result is only comparable to another with the same hash and task count.
- The runner captures the `dsh-regress` version before each model run; `dshRegressChanged` marks a mid-run version change.
- `results.json` keeps per-case pass/time/tokens/timeouts; raw transcripts stay local.

## Limitations

- The published rows use two local model profiles on one Windows machine and a local gateway. They are evidence for this harness, not a universal model ranking.
- The starter suite is saturated: both models now pass 8/8 and each passes 23/24 attempts under `--repeat 3`, with a different flaky case. A focused repeat-5 run then showed ds's `deep-merge` at 2/5 and `map-limit` at 3/5, so single-run 8/8 rows hide real timeout variance. The long pack passes for both in two repeat-3 runs. The hard pack passed 3/3 at repeat 1 and 9/9 in two 3-task repeat-3 runs; the first 4-task repeat-3 run (with `mock-brain-settings`) had ds at 4/4 but nova at 3/4 because `portfolio-rebalance` was 2/3 with one 600s timeout, so wall-time variance still decides some hard-pack gates. A fifth case, `plugin-mcp-bridge`, was added on 2026-12-01; its single-case smoke passed for both models, and in the first 5-task repeat-1 run ds passed 5/5 while nova passed 4/5 because its plugin run hit the 600s budget even though the workspace's tests passed afterward. Hard-pack gates remain finishing-sensitive.
- Timeouts vary between runs at the same budget; a single timeout is not a permanent capability label.
- Costs are estimated from the suite's pricing block, not billed amounts.
- No contamination review or private holdout yet; public tasks may appear in model training data over time.

## Reproducing

Use the same suite SHA, the same DSH version, the same profile settings, and a stable `dsh-regress` install. Do not edit a linked working tree during a run. See [operations.md](operations.md).
