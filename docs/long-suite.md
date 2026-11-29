# Long-horizon suite / 长任务包

`suite-long.yml` is intentionally separate from `suite.yml`: its tasks need more steps, more files, and a larger budget, so mixing rows would make the starter leaderboard incomparable.

## Tasks

| Task | What it measures |
| --- | --- |
| `feature-cli-tags` | Tag parsing, tag filtering, a `done` command, and JSON persistence across a CLI and a store module. |
| `token-budget-router` | Deterministic model routing: cost arithmetic, context limits, availability, lexicographic tie-breaking, and a no-candidate error. |

Both use a 10-minute per-case budget. They are still deterministic: tests and pinned test files decide pass/fail; no judge.

## Run

```sh
node run.mjs --models models.json --suite suite-long.yml --repeat 1
```

Add `--repeat 3` to measure flakiness, or `--case feature-cli-tags` for one task. Results are written under `results/<runId>/` with the suite's own SHA.

## Validation

`npm run validate` checks all three suites: hashes, fixture existence, and that each **unfixed** fixture fails. CI runs the same commands.

## Status

First official run: `results/20261129132722/results.json`, `suite-long.yml` SHA-256 `01d46871c5ae2df7121f0df6959f5fba1e6d11bd55208763ed180036a82a1aee`, `dsh-regress 0.1.12`, repeat 3. Both models passed 2/2 cases and 6/6 attempts with no flaky cases; ds 13m47s, nova 29m46s. A second repeat-3 run (`results/20261129190019`) also passed 6/6 for both; nova finished in 16m09s this time, so pass rate is stable while wall time varies. The starter leaderboard remains eight tasks; long-pack results get their own section and are never mixed with starter rows.