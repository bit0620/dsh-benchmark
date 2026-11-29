# DSH Benchmark leaderboard

Three verified runs. All used a local Magpie gateway, DSH `0.2.2-rc.5`, one attempt per case, and `requireExitZero: false`. **The suite has since grown from 3 to 7 tasks and now includes `file_sha256` integrity checks; rows are not directly comparable across runs.**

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
- `scaffold-plugin-bundle` budget: 240s → 600s after it timed out twice in the first run.
- The two runs are **not directly comparable**; the first is kept as historical evidence. Raw transcripts live under `results/runs/` and are gitignored.

Rules:

- One row per model and DSH version.
- The result must come from `suite.yml` in this repository (or a task pack explicitly linked in the PR).
- Include the profile definition (model id, provider, reasoning effort).
- Failed runs are welcome; they are evidence, not embarrassment.