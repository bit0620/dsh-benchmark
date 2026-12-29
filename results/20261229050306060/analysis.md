# DSH Benchmark · 20261229050306060

Suite: `suite-bugs.yml` · SHA-256 `bc9426004c0bf6994976fabf30d566d57c602010f8a16fedffce0969663958a8` · repeat: 2 · cases: bug-ray-batcher,bug-inbox-schema · generated 2026-12-29T05:27:57.232Z

| Rank | Model | Gate | Cases | Timeouts | Tokens | Time | Est. cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | SenseNova 6.8 Flash Lite | pass | 2/2 (100%) | 0 | 554979 | 9m 58s | $0.0243 |
| 2 | DeepSeek V4.1 Flash Max (Trae) | pass | 2/2 (100%) | 0 | 562686 | 9m 12s | $0.1649 |
| 3 | DeepSeek V4.1 Flash (WorkBuddy) | fail | 1/2 (50%) | 0 | 307463 | 1m 48s | $0.0095 |
| — | GLM 5.3 Flash Trial | error | — | — | — | — | — |

## Reliability · 稳定性与失败信号

| Model | Strict cases · 95% Wilson | Passed samples | Unstable / repeated | p50 / p95 (s) | Tool errors | Failure signals |
| --- | --- | --- | --- | --- | --- | --- |
| SenseNova 6.8 Flash Lite | 34.2% – 100.0% | 4/4 | 0/2 | 118.3 / 221.2 | 17 | — |
| DeepSeek V4.1 Flash (WorkBuddy) | 9.5% – 90.5% | 3/4 | 1/2 | 25.7 / 28.3 | 14 | test-assertion × 1 |
| DeepSeek V4.1 Flash Max (Trae) | 34.2% – 100.0% | 4/4 | 0/2 | 147.1 / 158.9 | 25 | — |
| GLM 5.3 Flash Trial | — | — | — | — | — | runner-error × 1 |

Wilson intervals use strict outcomes for the selected tasks. Samples exclude retries. Failure labels describe observed signals only.
- DeepSeek V4.1 Flash (WorkBuddy) · bug-inbox-schema (flaky) · 1/2 samples passed · test-assertion

| A | B | Only A passed | Only B passed | Ties | A − B (pp) |
| --- | --- | --- | --- | --- | --- |
| SenseNova 6.8 Flash Lite | DeepSeek V4.1 Flash (WorkBuddy) | 1 | 0 | 1 | 50.0 |
| SenseNova 6.8 Flash Lite | DeepSeek V4.1 Flash Max (Trae) | 0 | 0 | 2 | 0.0 |
| DeepSeek V4.1 Flash (WorkBuddy) | DeepSeek V4.1 Flash Max (Trae) | 0 | 1 | 1 | -50.0 |

Estimated costs use configured prices, not invoices. Keep raw transcripts local under `results/runs/`.