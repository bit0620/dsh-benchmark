# DSH Benchmark leaderboard

**2026-12-29 · [Two-task pilot and failure analysis](results/20261229050306060/pilot.md)** · 3 configurations × 2 bug tasks × 2 attempts, 11/12 attempts passed. A fourth configuration could not reach its service and is excluded. This pilot is separate from the full runs below.

Fifteen verified full runs (six starter runs, one starter repeat-2 run, one starter repeat-3 run, two long-pack repeat-3 runs, one hard-pack 3-task run, two hard-pack 3-task repeat-3 runs, one hard-pack 4-task repeat-3 run, one hard-pack 5-task run); a focused repeat-5 run on four timeout-prone starter cases is recorded in [docs/flakiness.md](docs/flakiness.md). All used a local Magpie gateway, DSH `0.2.2-rc.5`, and `requireExitZero: false`. **The starter suite has since grown from 3 to 8 tasks and now includes `file_sha256` integrity checks; long-pack and hard-pack rows are separate and not comparable.**

> 中文：以下均为真实运行，同一轮内按通过率、再按 token 数排序；starter 任务数从 3 扩到 8，跨轮数字不可直接比较。口径见 [README](README.md)，运行索引见 [docs/runs.md](docs/runs.md)，分析见 [docs/analysis.md](docs/analysis.md)，方法见 [docs/methodology.md](docs/methodology.md)。

## 2026-12-01 hard-pack 5-task run (5 tasks, suite-hard SHA-256)

| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | ds (group/ds) | pass | 5/5 (100%) | 0 | 1,332,316 | 11m 43s | $0.0496 |
| 2 | nova (group/nova) | fail | 4/5 (80%) | 1 | 777,866 | 31m 46s | $0.0252 |

Run summary: `results/20261201180311/results.json`; `suite-hard.yml` SHA-256 `01bcca648340b7388a1056a79f0a720ffae1c3709a52f952a46a5b0c665952ac`, `dsh-regress 0.1.12`. The pack gained a fifth case, `plugin-mcp-bridge`. ds passed all five cases (plugin 325.8s / 757,661 tokens). nova passed the first four, but `plugin-mcp-bridge` hit the 600s budget at 258,747 tokens; the workspace's `node --test` passed 9/9 after the timeout, so this is a finishing/verification failure rather than a correctness failure. nova's wall time includes the timeout.

## 2026-12-01 hard-pack repeat-3 run (4 tasks × 3, suite-hard SHA-256)

| Rank | Model | Gate | Cases | Timeouts | Flaky cases | Tokens | Time | Est. cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | ds (group/ds) | pass | 4/4 (100%) | 0 | none | 1,415,536 | 30m 23s | $0.0640 |
| 2 | nova (group/nova) | fail | 3/4 (75%) | 1 | `portfolio-rebalance` (2/3) | 1,446,106 | 58m 53s | $0.0499 |

Run summary: `results/20261201103038/results.json`; `suite-hard.yml` SHA-256 `de3fbb14b8ba3882c30290f91a6e7edabd7a5a886864c3a44f6aa680bb72c2a5`, `dsh-regress 0.1.12`. The pack gained a fourth case, `mock-brain-settings`; it passed 6/6 attempts across both models (ds 442s / 372,434 tokens; nova 719s / 278,651 tokens). ds passed all 12 attempts. nova passed 11/12: `portfolio-rebalance` attempt 1 hit the 600s budget (205,961 tokens), attempts 2 and 3 passed in 319s and 484s, so the case is flaky and the strict gate fails. nova's wall time (58m53s) was inflated by that timeout and by other local sessions running concurrently; compare pass rates first, wall times second.

## 2026-11-29 hard-pack repeat-3 run #2 (3 tasks × 3, suite-hard SHA-256)

| Rank | Model | Gate | Cases | Timeouts | Flaky cases | Tokens | Time | Est. cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | nova (group/nova) | pass | 3/3 (100%) | 0 | none | 777,872 | 15m 14s | $0.0373 |
| 2 | ds (group/ds) | pass | 3/3 (100%) | 0 | none | 1,236,014 | 26m 10s | $0.0619 |

Run summary: `results/20261129201028/results.json`; same `suite-hard.yml` SHA-256 as the first hard runs, `dsh-regress 0.1.12`. Both models pass 9/9 attempts with no flaky cases again. ds used more tokens than in the first repeat-3 run (1.24M vs 994k) but finished faster (26m10s vs 37m10s); one `portfolio-rebalance` attempt took 400s / 439k tokens yet still passed. The pass rate is stable while cost and wall time vary.

## 2026-11-29 long-horizon repeat-3 run #2 (2 tasks × 3, suite-long SHA-256)

| Rank | Model | Gate | Cases | Timeouts | Flaky cases | Tokens | Time | Est. cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | ds (group/ds) | pass | 2/2 (100%) | 0 | none | 532,849 | 12m 42s | $0.0240 |
| 2 | nova (group/nova) | pass | 2/2 (100%) | 0 | none | 658,559 | 16m 09s | $0.0270 |

Run summary: `results/20261129190019/results.json`; same `suite-long.yml` SHA-256 as the first long run, `dsh-regress 0.1.12`. Both models pass 6/6 attempts with no flaky cases. nova finished much faster than in the first run (16m09s vs 29m46s) with similar tokens, so the first run's wall time was not stable; the pass rate is.

## 2026-11-29 hard-pack repeat-3 run (3 tasks × 3, suite-hard SHA-256)

| Rank | Model | Gate | Cases | Timeouts | Flaky cases | Tokens | Time | Est. cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | nova (group/nova) | pass | 3/3 (100%) | 0 | none | 752,215 | 19m 44s | $0.0311 |
| 2 | ds (group/ds) | pass | 3/3 (100%) | 0 | none | 994,101 | 37m 10s | $0.0398 |

Run summary: `results/20261129160542/results.json`. Each case ran three times, same suite SHA as the first hard-pack run, `dsh-regress 0.1.12`. Both models pass 9/9 attempts with no flaky cases. nova uses 24% fewer tokens and finishes 17m26s faster. The tightest moment was ds's first `usage-rollup` attempt at 546.3s of its 600s budget; attempts 2 and 3 took 226.4s and 206.1s.

## 2026-11-29 hard-pack run (3 tasks, suite-hard SHA-256)

| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | nova (group/nova) | pass | 3/3 (100%) | 0 | 368,283 | 6m 17s | $0.0151 |
| 2 | ds (group/ds) | pass | 3/3 (100%) | 0 | 604,001 | 11m 44s | $0.0220 |

Run summary: `results/20261129154536/results.json`; `suite-hard.yml` SHA-256 `f980e5f1ae308ceb55f37a937f794a3b1020a4e52e8bb5b3282108c5bf436054`, `dsh-regress 0.1.12`. Both models pass the exact-contract pack with zero timeouts; nova uses 39% fewer tokens and finishes 5m27s faster. `usage-rollup` drives the gap: nova 94s / 70,187 tokens versus ds 380s / 380,289 tokens. On `portfolio-rebalance` ds uses fewer tokens (130k vs 235k) at nearly the same wall time.

## 2026-11-29 repeat-3 run (8 tasks × 3, suite SHA-256)

| Rank | Model | Gate | Cases | Timeouts | Flaky cases | Tokens | Time | Est. cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | ds (group/ds) | fail | 7/8 (88%) | 0 | `scaffold-plugin-bundle` (2/3) | 1,748,199 | 43m 38s | $0.0650 |
| 2 | nova (group/nova) | fail | 7/8 (88%) | 1 | `deep-merge` (2/3) | 1,792,254 | 41m 13s | $0.0603 |

Run summary: `results/20261129141251/results.json`. Each case ran three times, same suite SHA as the clean and repeat-2 runs, `dsh-regress 0.1.12`. Both models pass 23/24 attempts but fail the strict gate on one flaky case each. ds's `scaffold-plugin-bundle` attempt 1 omitted `dsh.bundle.patch` from `package.json`, failing a JSON check and a command check; attempts 2 and 3 passed. nova's `deep-merge` attempt 3 hit the 240s budget; attempts 1 and 2 passed in 83s and 133s. The summary was written before the runner added row-level `flakyCases`, so the flaky ids come from per-case `flaky` flags.

## 2026-11-29 long-horizon run (2 tasks × 3, suite-long SHA-256)

| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | ds (group/ds) | pass | 2/2 (100%) | 0 | 684,391 | 13m 47s | $0.0293 |
| 2 | nova (group/nova) | pass | 2/2 (100%) | 0 | 690,823 | 29m 46s | $0.0252 |

Run summary: `results/20261129132722/results.json`; `suite-long.yml` SHA-256 `01d46871c5ae2df7121f0df6959f5fba1e6d11bd55208763ed180036a82a1aee`, `dsh-regress 0.1.12`. Both models pass all six attempts of `feature-cli-tags` and `token-budget-router`, with no flaky cases; nova takes more than twice as long for similar token usage.

## 2026-11-29 flakiness run (8 tasks × 2, suite SHA-256)

| Rank | Model | Gate | Cases | Timeouts | Flaky cases | Tokens | Time | Est. cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | ds (group/ds) | pass | 8/8 (100%) | 0 | none | 1,485,890 | 27m 40s | $0.0627 |
| 2 | nova (group/nova) | fail | 6/8 (75%) | 2 | `map-limit`, `idempotent-migration` | 1,459,173 | 43m 29s | $0.0525 |

Run summary: `results/20261129121418/results.json`. Each case ran twice, same suite SHA as the clean 8-task run, `dsh-regress 0.1.12`. ds passes 16/16 attempts. nova passes 6/8 cases; `map-limit` and `idempotent-migration` each pass once and time out once, so both are `flaky` and fail the strict gate. This is why single-run rows need the repeat caveat.

## 2026-11-29 run (8 tasks, suite SHA-256)

| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost | DSH version | Date |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | nova (group/nova) | pass | 8/8 (100%) | 0 | 695,083 | 25m 41s | $0.0253 | 0.2.2-rc.5 | 2026-11-29 |
| 2 | ds (group/ds) | pass | 8/8 (100%) | 0 | 1,137,375 | 20m 58s | $0.0440 | 0.2.2-rc.5 | 2026-11-29 |

Run summary: `results/20261129112116/results.json`. Suite SHA-256 `048d2d56a0b60a56dca2dd88756a1727eefd90d3d4e9a39eab37ad5a8a73198d`; both models ran `dsh-regress 0.1.11`. Both pass all eight tasks with zero timeouts: nova uses 39% fewer tokens, while ds finishes 4m43s faster. The new `plugin-tool-wordcount` task dominates the token gap (ds 616k vs nova 120k). A pilot run of the same suite had nova time out on `retry-client` and `deep-merge`, so single-run timeout variance is real even at 8/8.

## 2026-11-29 run (7 tasks, suite SHA-256)

| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost | DSH version | Date |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | ds (group/ds) | pass | 7/7 (100%) | 0 | 543,948 | 12m 16s | $0.0221 | 0.2.2-rc.5 | 2026-11-29 |
| 2 | nova (group/nova) | pass | 7/7 (100%) | 0 | 555,142 | 13m 2s | $0.0232 | 0.2.2-rc.5 | 2026-11-29 |

Run summary: `results/20261129095211/results.json`. Suite SHA-256 `1e929aad1474b34f6c658a84e12be435f550f53b3bc50c8d5d7db6c69150d1a9`. Both models pass all seven tasks; ds wins on tokens by about 2% and finishes 47s faster. The 6-task run's `retry-client` timeout did not reproduce at the same 240s budget, so this run also shows per-run variance rather than a stable capability gap.

## 2026-11-29 run (6 tasks, integrity checks)

| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost | DSH version | Date |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | ds (group/ds) | pass | 6/6 (100%) | 0 | 412,110 | 6m 34s | $0.0169 | 0.2.2-rc.5 | 2026-11-29 |
| 2 | nova (group/nova) | fail | 5/6 (83%) | 1 | 604,581 | 25m 57s | $0.0171 | 0.2.2-rc.5 | 2026-11-29 |

Run summary: `results/20261129091847/results.json`. ds passes all six tasks in 6m34s. nova passes five but times out on `retry-client` (240s); it passes `scaffold-plugin-bundle` in 558s and `map-limit` within budget. The two models cost roughly the same, while ds finishes 4× faster and uses ~32% fewer tokens.

## 2026-11-29 run (5 tasks)

| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost | DSH version | Date |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | ds (group/ds) | pass | 5/5 (100%) | 0 | 304,843 | 3m 20s | $0.0117 | 0.2.2-rc.5 | 2026-11-29 |
| 2 | nova (group/nova) | fail | 4/5 (80%) | 1 | 215,207 | 12m 35s | $0.0074 | 0.2.2-rc.5 | 2026-11-29 |

Run summary: `results/20261129090029/results.json`. ds passes all five tasks; nova times out on `fix-broken-tests` (240s) and passes the other four. The two new coding tasks are passed by both models, so the timeout is the only separator in this run.

## 2026-11-29 run (3 tasks, 10-minute scaffold budget)

| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost | DSH version | Date |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | nova (group/nova) | pass | 3/3 (100%) | 0 | 143,472 | 7m 26s | $0.0047 | 0.2.2-rc.5 | 2026-11-29 |
| 2 | ds (group/ds) | pass | 3/3 (100%) | 0 | 173,536 | 1m 48s | $0.0064 | 0.2.2-rc.5 | 2026-11-29 |

Run summary: `results/20261129082543/results.json` (dsh-regress 0.1.4).

Both profiles passed all three starter tasks with zero timeouts. ds was faster (1m48s vs 7m26s); nova used fewer tokens (143k vs 173k). Ranking follows pass rate, then tokens.

## 2026-11-28 run (4-minute budget)

| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost | DSH version | Date |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | nova (group/nova) | fail | 1/3 (33%) | 2 | 144,653 | 11m 46s | $0.0037 | 0.2.2-rc.5 | 2026-11-28 |
| 2 | ds (group/ds) | fail | 1/3 (33%) | 1 | 611,030 | 6m 6s | $0.0175 | 0.2.2-rc.5 | 2026-11-28 |

Run summary: `results/20261128065728/results.json` (dsh-regress 0.1.1).

## What changed between runs

- `dsh-regress` 0.1.1 → 0.1.4: headless tasks now go through stdin, fixing the Windows `.cmd` shim rejecting multi-line arguments; timeout counts are also recorded.
- `dsh-regress` 0.1.5 → 0.1.6: `file_sha256` checks are enforced; CRLF is normalized to LF by default so Windows checkouts do not produce false mismatches.
- `scaffold-plugin-bundle` budget: 240s → 600s after it timed out twice in the first run.
- Task count grew 3 → 5 → 6 → 7 → 8. A run with a different task count is **not directly comparable**; earlier runs are kept as historical evidence. Raw transcripts live under `results/runs/` and are gitignored.
- Runs from `20261129095211` onward record `suiteSha256` (CRLF-normalized), tying each result to the exact task definition.
- `20261129141251` (repeat 3) showed agent-side flakiness on both models: ds omitted `dsh.bundle.patch` once, nova timed out once on `deep-merge`. Single-run 8/8 rows should be read with that variance in mind.
- `20261129160542` (hard repeat 3) had no flaky cases; the tightest attempt was ds's first `usage-rollup` at 546s of the 600s budget.

Rules:

- One row per model and DSH version.
- The result must come from `suite.yml` in this repository (or a task pack explicitly linked in the PR).
- Include the profile definition (model id, provider, reasoning effort).
- Failed runs are welcome; they are evidence, not embarrassment.
