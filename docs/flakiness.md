# Flakiness and repeat runs / 抖动与重复运行

A single pass is not a reliability estimate. Use `--repeat N`:

```sh
node run.mjs --models models.json --repeat 3
```

## Reading the result

- Each case has `attempts[]` in the raw dsh-regress result; the benchmark row's `cases[].passRate` is `passed / completed attempts`.
- A case with some passes and some failures is `flaky: true`. The strict gate treats a flaky case as a failure.
- A timeout is a failed attempt; `timeouts` counts attempts that hit the budget. It can happen even when the workspace already contains a plausible solution: the budget measures whether the run finished, not only whether the code was correct.
- The per-case `durationMs` and `tokens` are sums over attempts, so a retried case costs more in the row.

## What to report

Report the attempt count, the pass rate, the flaky case ids, and whether the gate passed. Do not compare a repeat-3 row with a repeat-1 row as if they were the same measurement.

## Interpreting a difference

A model that passes 3/3 is stronger evidence than one that passes 1/1. A case that passes 2/3 is not “basically passing”; it is flaky under this budget. Keep the timeout budget in the row so the result can be reproduced.

## Observed

- `20261129121418` (repeat 2): ds 16/16; nova 6/8, with `map-limit` and `idempotent-migration` at 1/2 each.
- `20261129141251` (repeat 3): both models 23/24. ds's `scaffold-plugin-bundle` passed 2/3 (one attempt omitted `dsh.bundle.patch`); nova's `deep-merge` passed 2/3 (one attempt hit the 240s budget).
- `20261129160542` (hard pack, repeat 3): both models 9/9 with no flaky cases. ds's first `usage-rollup` attempt took 546s of a 600s budget; attempts 2-3 took 226s/206s. A slow attempt is not a failure, but the budget margin is thin.
- `20261129201028` (hard pack, repeat 3 #2): both models 9/9 again, no flaky. ds's `portfolio-rebalance` attempt 1 took 400s / 439k tokens but still passed; the pass rate is stable while cost and time vary.
- `20261201103038` (hard pack 4 tasks, repeat 3): ds 12/12 attempts, no flaky, in 30m23s. nova 11/12: `usage-rollup` 3/3, `portfolio-rebalance` 2/3, `junit-escape` 3/3, `mock-brain-settings` 3/3; the portfolio attempt 1 hit the 600s budget (205,961 tokens, 13 tool calls), attempts 2 and 3 passed in 319s and 484s, so portfolio is flaky and nova fails the strict gate. The new `mock-brain-settings` case passed 6/6 across both models (ds 442s / 372,434 tokens; nova 719s / 278,651 tokens).
- `20261201174924` (focused 1: `plugin-mcp-bridge`): both models passed 1/1 with no timeouts; ds 3m55s / 271,969 tokens, nova 9m14s / 35,445 tokens.
- `20261201180311` (hard pack 5 tasks, repeat 1): ds passed 5/5 cleanly in 11m43s / 1,332,316 tokens; nova passed 4/5, with `plugin-mcp-bridge` hitting the 600s budget at 258,747 tokens. Its workspace passed `node --test` 9/9 after the timeout, so the failure is finishing variance, not a missed contract.
- `20261129171028` (focused repeat 5: `retry-client`, `deep-merge`, `map-limit`, `idempotent-migration`): ds passed `retry-client` 5/5 and `idempotent-migration` 5/5, but `deep-merge` only 2/5 (three 240s timeouts, two fast passes at 73s/143s) and `map-limit` 3/5 (two 240s timeouts, passes at 189-193s); the strict gate fails on the two flaky cases; nova's side had `retry-client` 5/5, `deep-merge` 4/5, `map-limit` 5/5, and `idempotent-migration` 4/5, with two 240s timeouts total and a different flaky set; both models fail the strict gate.
- `20261129193424` (focused repeat 3: `scaffold-plugin-bundle`, `plugin-tool-wordcount`): both models passed 6/6 attempts with no flaky cases. The DSH plugin tasks are stable under repeats, unlike the timeout-prone cases above. The timed-out workspaces already contained plausible implementations, so the budget measured finishing behavior, not just correctness.

Runs with any flaky case fail the strict gate despite high attempt pass rates, which is the point of the repeat knob: a single 8/8 row hides this variance. Focused repeats are also expensive: ds's side used 2.08M tokens over 54.5 minutes for 20 attempts, and the timeouts themselves consumed hundreds of thousands of tokens.

## Raw evidence

`results/runs/<runId>/<model>/cases/<case>/attempt-N/meta.json` keeps each attempt's `timedOut`, `durationMs`, `usage`, and `checks`. These raw files stay local and are gitignored.