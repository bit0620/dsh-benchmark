# What the runs show / 结果观察

This is an interpretation of the verified rows in [LEADERBOARD.md](../LEADERBOARD.md); it is not a claim about the models outside this harness.

## Pass rate stopped separating, cost still does

The starter suite grew from 3 to 8 tasks. Early runs had failures and timeouts on both profiles; by the 8-task clean run both models pass every task. The difference is now in cost and shape:

- nova uses fewer tokens overall (695k vs 1.14M) and wins the token tie-break.
- ds finishes faster (20m58s vs 25m41s).
- The new `plugin-tool-wordcount` task accounts for most of the gap: ds spent 616k tokens there, nova 120k. The task asks the agent to read the DSH bundle contract and write a tool with tests, so documentation lookup is a real cost.

## Timeouts are variance, not a stable verdict

`retry-client` timed out for nova in the 6-task run, passed in the 7-task run, timed out in an 8-task pilot, and passed in the clean 8-task run. `deep-merge` showed the same pattern. The repeat-2 run made this concrete: nova's `map-limit` and `idempotent-migration` each passed once and timed out once, so both were marked flaky; ds passed all 16 attempts. The repeat-3 run added the other side: ds's `scaffold-plugin-bundle` failed once without a timeout (the attempt omitted `dsh.bundle.patch`), and nova's `deep-merge` timed out once in three tries. A focused repeat-5 run made the timeout pattern starker: ds passed `retry-client` and `idempotent-migration` 5/5 each, but `deep-merge` only 2/5 and `map-limit` 3/5, with five 240s timeouts across those two cases; their workspaces already contained plausible implementations, and the deep-merge passes came fast (73s/143s). nova showed a milder version with a different shape: `retry-client` 5/5, `deep-merge` 4/5, `map-limit` 5/5, and `idempotent-migration` 4/5, with two 240s timeouts total; its flaky cases are deep-merge and idempotent, not the ones that hurt ds. A plugin-focused repeat 3 was stable instead: both models passed `scaffold-plugin-bundle` and `plugin-tool-wordcount` 6/6 with no flaky cases, so the timeout variance is task-specific, not harness-wide. A single timeout or single failure is useful evidence about that attempt, not a permanent capability label. Use repeats before making a claim.

## Budget margins matter

The focused repeat-5 run also shows how close some cases sit to their 240s wall: `retry-client` passes in roughly 84-143s, `map-limit` around 189-193s, while `deep-merge` is bimodal — fast passes at 73-143s or a full 240s timeout. A pass at ~190s is real, but a single pass is not evidence that the next attempt will fit. nova's map-limit passes reached 188-228s, close to the wall, yet all five passed, while the same case timed out twice for ds — the margin is model-dependent. This is why the leaderboard reports timeouts and why repeats change the interpretation.

## Timeouts are often finishing failures

The timed-out focused attempts left plausible implementations in the workspace and were still writing scratch verification scripts when the 240s budget expired (one deep-merge attempt had reached step 18, one map-limit attempt step 10). Checks do not run after a timeout, so the row records a failure even when the code might have passed. That is a deliberate contract — the budget is part of the task — but it means a timeout says as much about finishing discipline and verification method as about correctness.

## The suite needs a harder pack

Both profiles reaching 8/8 means the starter pack is now a floor, not a ceiling. The long pack (`suite-long.yml`) adds multi-file and routing tasks; in its first repeat-3 run both models passed 2/2 cases and 6/6 attempts, but nova took 29m46s versus ds 13m47s. A second repeat-3 run also passed 6/6 for both; nova finished in 16m09s this time, so the first run's wall time was not stable, while the pass rate was. The hard pack (`suite-hard.yml`) adds exact-contract work — validated JSONL aggregation, integer-cent rebalancing, and XML serialization with control-character handling — where one sloppy edge case fails the case. In its first run both models passed 3/3: nova used 368k tokens in 6m17s, ds 604k in 11m44s. At repeat 1 the exact contracts widened the token gap rather than separating pass rates; `usage-rollup` alone was 70k versus 380k tokens. At repeat 3 both models passed 9/9 with no flaky cases: nova 752k tokens in 19m44s, ds 994k in 37m10s. The only near-budget moment was ds's first `usage-rollup` attempt at 546s of its 600s budget. A second repeat-3 run also passed 9/9 for both; ds used 1.24M tokens in 26m10s and nova 778k in 15m14s, and one ds `portfolio-rebalance` attempt took 400s / 439k tokens yet passed. The pass rate is stable while cost and time vary. On 2026-12-01 a fourth hard case, `mock-brain-settings`, joined the pack; in the first 4-task repeat-3 run ds passed 4/4 and 12/12 attempts (30m23s / 1.42M tokens), while nova passed 3/4 because `portfolio-rebalance` was 2/3 — attempt 1 hit the 600s budget, attempts 2-3 passed in 319s and 484s — so nova failed the strict gate on a flaky case. `mock-brain-settings` passed 6/6 attempts itself; the new task did not introduce the flakiness, but the run shows that wall-time variance remains a gate risk on the existing hard cases. Harder work lives in these packs rather than making the starter suite incomparable. On 2026-12-01 the hard pack gained a fifth case, `plugin-mcp-bridge`, which exercises a deterministic MCP-like stdio server, JSON-RPC tool calls, timeouts, startup failures, and plugin tool registration; its reference implementation passes 9/9 and a single-case smoke passed for both models. In the first 5-task repeat-1 run (`20261201180311`), ds passed 5/5 in 11m43s / 1,332,316 tokens; nova passed 4/5, with `plugin-mcp-bridge` hitting the 600s budget at 258,747 tokens, so the strict gate fails on finishing variance rather than a correctness gap.

## Task shape flips the time ranking

On the starter suite ds finished faster (20m58s vs 25m41s); on the hard pack nova finished faster (6m17s vs 11m44s) and used fewer tokens (368k vs 604k). `usage-rollup` accounts for most of the difference: nova passed it in 94s / 70k tokens, ds in 380s / 380k. There is no single "faster model" across packs, which is why rows stay pack-specific instead of collapsing into one score.

## Practical takeaways

- Treat a single-run 8/8 as one sample; run `--repeat 3`, or a focused repeat 5 on the timeout-prone cases, before claiming stability.
- A timeout is often a finishing/verification failure: inspect the workspace before calling it a correctness failure.
- DSH plugin tasks are stable under repeats but token-heavy; budget tokens as well as wall time.
- Compare rows only within the same suite SHA and the same case set.

## What to watch next

- Hard-pack pass rates: whether exact contracts separate the profiles where the starter suite no longer does.
- Long-pack pass rates and whether the multi-file task separates profiles.
- Token cost of the DSH plugin task across repeated attempts.
- Wall time under the same 240s/600s budgets, and whether timeout-prone cases fail on correctness or on finishing behavior.
- No judge: every number here comes from tests, files, JSON, or exit codes.