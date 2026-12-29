# DSH Benchmark · 20261229071028443

Suite: `all` · SHA-256 `5c296936aad7dadcfb74e89737717a029b9f9773ec58588fd25eab337eb4fc8d` · repeat: 1 · generated 2026-12-29T07:40:53.555Z

| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | SenseNova 6.8 Flash Lite | fail | 48/50 (96%) | 1 | 6122094 | 30m 25s | $0.2605 |

## Reliability · 稳定性与失败信号

| Model | Strict cases · 95% Wilson | Passed samples | Unstable / repeated | p50 / p95 (s) | Tool errors | Failure signals |
| --- | --- | --- | --- | --- | --- | --- |
| SenseNova 6.8 Flash Lite | 86.5% – 98.9% | 48/50 | — | 139.3 / 230.6 | 201 | timeout-agent × 1, test-assertion × 1 |

Wilson intervals use strict outcomes for the selected tasks. Samples exclude retries. Failure labels describe observed signals only.
- SenseNova 6.8 Flash Lite · data-pass-at-k · 0/1 samples passed · timeout-agent
- SenseNova 6.8 Flash Lite · tool-json-deltas · 0/1 samples passed · test-assertion

Estimated costs use configured prices, not invoices. Keep raw transcripts local under `results/runs/`.