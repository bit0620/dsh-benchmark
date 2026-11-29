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

`npm run validate` checks both suites: hashes, fixture existence, and that each **unfixed** fixture fails. CI runs both too.

## Status

No official model rows for this pack yet. The starter leaderboard remains eight tasks; long-pack results should get their own section and never be mixed with starter rows.