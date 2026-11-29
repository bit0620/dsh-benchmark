# FAQ

> 中文摘要：当前是 starter pack，两个模型都通过时仍可用 token、耗时和超时区分；单轮结果不是 flaky 估计，需要 `--repeat 3`；只有同一 `suiteSha256` 和 task 数的行才可直接比较；如果全局 `dsh-regress` 是 linked checkout，运行期间不要改它。完整中文版见 [faq.zh.md](faq.zh.md)。

## Both models pass the same tasks. Is the benchmark useless?

No. The current set is a starter pack: it is meant to be passable by a competent DSH agent, and it separates models by **cost, time, and timeout behavior** even when both reach 8/8. The 8-task run already shows a large difference in the plugin tool task (one model spent several times more tokens). Harder, long-horizon packs are planned in [task-ideas.md](task-ideas.md); shipped packs are described in [long-suite.md](long-suite.md) and [hard-suite.md](hard-suite.md).

## Why do token counts vary so much between runs?

An agent can spend tokens reading DSH docs, retrying a failing test command, or exploring files. That is real cost, so it is reported rather than hidden. Compare runs with the same suite SHA and the same task count.

## Why did a task pass in one run and time out in another?

The default budget is a hard wall. A single run is not a flakiness estimate; use `--repeat 3` for that. A timeout can happen when the workspace already contains a plausible implementation and the agent is still verifying, so it measures finishing within the budget, not only correctness. Report timeouts separately, and do not turn a timeout into a model-quality claim without repeats.

## Why does one model finish faster but cost more?

Time and tokens measure different things: a model can reason for a long time with few tokens, or move quickly while reading a lot of context. The leaderboard ranks by pass rate first, then tokens, and reports wall time separately.

## Why not compare rows across runs?

The task count and `suiteSha256` change as the benchmark grows. A row is only comparable to another row with the same suite hash and task count.

## Why is `dsh-regress` sometimes a linked checkout?

During development the global command can point at a working tree. The runner records the version per model and sets `dshRegressChanged` if it changes mid-run. For a published result, use a stable install and do not edit the linked tree during the run.