# Flakiness and repeat runs / 抖动与重复运行

A single pass is not a reliability estimate. Use `--repeat N`:

```sh
node run.mjs --models models.json --repeat 3
```

## Reading the result

- Each case has `attempts[]` in the raw dsh-regress result; the benchmark row's `cases[].passRate` is `passed / completed attempts`.
- A case with some passes and some failures is `flaky: true`. The strict gate treats a flaky case as a failure.
- A timeout is a failed attempt; `timeouts` counts attempts that hit the budget.
- The per-case `durationMs` and `tokens` are sums over attempts, so a retried case costs more in the row.

## What to report

Report the attempt count, the pass rate, the flaky case ids, and whether the gate passed. Do not compare a repeat-3 row with a repeat-1 row as if they were the same measurement.

## Interpreting a difference

A model that passes 3/3 is stronger evidence than one that passes 1/1. A case that passes 2/3 is not “basically passing”; it is flaky under this budget. Keep the timeout budget in the row so the result can be reproduced.

## Raw evidence

`results/runs/<runId>/<model>/cases/<case>/attempt-N/meta.json` keeps each attempt's `timedOut`, `durationMs`, `usage`, and `checks`. These raw files stay local and are gitignored.