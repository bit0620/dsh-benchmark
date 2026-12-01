# Hard suite / 严格契约任务包

`suite-hard.yml` is separate from `suite.yml` because its tasks pin exact contracts — validation rules, deduplication, and stable output ordering — and a single sloppy edge case fails the whole case. Mixing its rows into the starter leaderboard would compare different task counts.

## Tasks

| Task | What it measures |
| --- | --- |
| `usage-rollup` | Parse a JSONL usage log with field validation, deduplicate events by id (first occurrence wins), aggregate input/output/cache tokens per session and model, sort sessions and models lexicographically, and avoid mutating the input. |
| `portfolio-rebalance` | Integer-cent portfolio rebalancing: target weights, per-symbol target shares, sell-funded buys, deterministic symbol ordering, validation errors, and no input mutation. |
| `junit-escape` | Exact JUnit XML serialization: element layout, defaults, all five XML escapes in attributes and text, and replacement of invalid control characters with U+FFFD. |
| `mock-brain-settings` | Mock BRAIN-style settings selection: region/universe/delay validation against a catalog, dataset availability, neutralization/decay/truncation defaults and errors, sorted field lists, and no input mutation. |
| `plugin-mcp-bridge` | A plugin that mounts a deterministic MCP-like server over stdio: JSON-RPC 2.0 initialize handshake, `tools/list`, `tools/call`, timeout and startup-failure errors, tool registration through a mock `ctx`, and clean shutdown. |

Each case uses a 10-minute budget. Checks stay deterministic: `node --test` plus a pinned test file, no judge.

## Design notes

- `usage-rollup`: a careless agent sums duplicate events, mutates the input array, or returns sessions in insertion order. The tests pin first-occurrence dedupe, non-mutation, and lexicographic ordering separately.
- `portfolio-rebalance`: a careless agent uses floating-point money, rounds shares up, or ignores that buys must be funded by cash plus sells. The tests pin integer cents, floor sizing, sell-funded buys, and explicit error messages.
- `junit-escape`: a careless agent escapes only `&` and `<`, forgets that attributes need quotes escaped, or leaves C0 control characters in the XML. The exact-document assertions catch each omission.
- `mock-brain-settings`: a careless agent skips dataset availability checks, applies the USA neutralization default everywhere, returns fields in catalog order, or mutates the input. The tests pin the validation messages and the canonical output separately.
- `plugin-mcp-bridge`: a careless agent writes request/response code without a line buffer, forgets the `notifications/initialized` message, leaves pending requests hanging on child exit, or never kills the server. The tests pin tool discovery, calls, JSON-RPC errors, timeouts, startup failures, and idempotent close.

## Run

```sh
node run.mjs --models models.json --suite suite-hard.yml --repeat 1
```

Add `--repeat 3` to measure flakiness, or `--case usage-rollup` for the single task. Results are written under `results/<runId>/` with this suite's own SHA.

## Validation

`npm run validate` checks all three suites: hashes, fixture existence, and that each **unfixed** fixture fails. CI runs the same commands, so a new hard task cannot land with tests that already pass.

## Status

First official run `20261129154536` used suite SHA `f980e5f1ae308ceb55f37a937f794a3b1020a4e52e8bb5b3282108c5bf436054`. Both models passed all three cases with zero timeouts: nova 6m17s / 368,283 tokens, ds 11m44s / 604,001 tokens. `usage-rollup` dominates the gap (nova 94s / 70,187 tokens; ds 380s / 380,289 tokens); on `portfolio-rebalance` ds used fewer tokens (130k vs 235k) at nearly the same wall time. The starter eight-task leaderboard stays separate; the hard-pack row lives in its own LEADERBOARD section.

Under `--repeat 3` (`20261129160542`, same suite SHA) both models passed 9/9 attempts with no flaky cases: nova 19m44s / 752,215 tokens, ds 37m10s / 994,101 tokens. The tightest attempt was ds's first `usage-rollup` at 546.3s of the 600s budget; attempts 2 and 3 took 226.4s and 206.1s. A second repeat-3 run (`20261129201028`) also passed 9/9 for both: ds 1.24M tokens in 26m10s, nova 778k in 15m14s; one ds `portfolio-rebalance` attempt took 400s / 439k tokens but passed.

| Case | ds | nova |
| --- | --- | --- |
| `usage-rollup` | 380s / 380,289 tokens | 94s / 70,187 tokens |
| `portfolio-rebalance` | 214s / 130,251 tokens | 217s / 234,563 tokens |
| `junit-escape` | 109s / 93,461 tokens | 65s / 63,533 tokens |

On 2026-12-01 the pack gained a fourth case, `mock-brain-settings` (mock BRAIN settings selection with catalog validation and deterministic defaults). The new `suite-hard.yml` SHA-256 was `de3fbb14b8ba3882c30290f91a6e7edabd7a5a886864c3a44f6aa680bb72c2a5`; the pack was then 4 cases / 12 checks. A single-case smoke run (`20261201102524`) passed for both models: ds 2m22s / 231,729 tokens, nova 2m14s / 82,912 tokens. In the first 4-task repeat-3 run (`20261201103038`), ds passed 4/4 and 12/12 attempts in 30m23s / 1,415,536 tokens; nova passed 3/4, with `portfolio-rebalance` at 2/3 (attempt 1 hit the 600s budget at 205,961 tokens; attempts 2-3 passed in 319s / 484s), so nova failed the strict gate on that flaky case. `mock-brain-settings` itself passed 6/6 attempts (ds 3/3 in 442s / 372,434 tokens; nova 3/3 in 719s / 278,651 tokens).

On 2026-12-01 the pack gained a fifth case, `plugin-mcp-bridge` (a deterministic MCP-like server over stdio plus a plugin that registers `mcp_echo`; tests pin the initialize handshake, `tools/list`, `tools/call`, JSON-RPC errors, timeouts, startup failures, and idempotent close). The current `suite-hard.yml` SHA-256 is `01bcca648340b7388a1056a79f0a720ffae1c3709a52f952a46a5b0c665952ac`, and the pack is now 5 cases / 17 checks. A single-case smoke run (`20261201174924`) passed for both models: ds 3m55s / 271,969 tokens, nova 9m14s / 35,445 tokens, no timeouts. The first 5-task repeat-1 run (`20261201180311`) had ds pass 5/5 in 11m43s / 1,332,316 tokens; nova passed 4/5 because `plugin-mcp-bridge` hit the 600s budget at 258,747 tokens, even though its workspace's tests passed 9/9 afterward.