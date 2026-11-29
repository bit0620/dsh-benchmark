# DSH Benchmark leaderboard

First verified run: **2026-11-28**. Both models used a local Magpie gateway, DSH `0.2.2-rc.5`, `dsh-regress 0.1.1`, repeat 1, and a 240-second per-case budget.

| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost | DSH version | Date |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | nova (group/nova) | fail | 1/3 (33%) | 2 | 144,653 | 11m 46s | $0.0037 | 0.2.2-rc.5 | 2026-11-28 |
| 2 | ds (group/ds) | fail | 1/3 (33%) | 1 | 611,030 | 6m 6s | $0.0175 | 0.2.2-rc.5 | 2026-11-28 |

Run summary: `results/20261128065728/results.json`.

## What happened

- **ds** passed `fix-broken-tests` (100s, 3/3 checks). It timed out on `scaffold-plugin-bundle` after 240s and 486k tokens, and failed `extract-log-report` because `report.json` was not created.
- **nova** timed out on `fix-broken-tests` and `scaffold-plugin-bundle` at 240s, then passed `extract-log-report` (225s, 4/4 checks).
- Both runs are one attempt per case; `requireExitZero` is false, so a non-zero headless exit does not by itself fail a case whose checks pass.
- Raw transcripts live under `results/runs/` and are gitignored.

## Reading this table

These are starter tasks, not a final ranking. A 4-minute budget is part of this run; two of the six attempts hit it. After this run, `scaffold-plugin-bundle` was given a 10-minute budget, so the next run is not directly comparable. The goal is to measure capability rather than only time pressure.

Rules:

- One row per model and DSH version.
- The result must come from `suite.yml` in this repository (or a task pack explicitly linked in the PR).
- Include the profile definition (model id, provider, reasoning effort).
- Failed runs are welcome; they are evidence, not embarrassment.