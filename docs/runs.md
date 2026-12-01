# Verified run index / 已验证运行索引

This is a navigation index; the numbers live in [LEADERBOARD.md](../LEADERBOARD.md) and each run's `results.json`.

| Run | Suite | Tasks | dsh-regress | Model result | Notes |
| --- | --- | ---: | --- | --- | --- |
| `20261128065728` | `suite.yml` | 3 | 0.1.1 | ds 1/3, nova 1/3 | 4-minute budget; historical |
| `20261129082543` | `suite.yml` | 3 | 0.1.4 | ds 3/3, nova 3/3 | stdin fix; scaffold 10m |
| `20261129090029` | `suite.yml` | 5 | 0.1.4 | ds 5/5, nova 4/5 | nova retry timeout |
| `20261129091847` | `suite.yml` | 6 | 0.1.6 | ds 6/6, nova 5/6 | integrity hashes |
| `20261129095211` | `suite.yml` | 7 | 0.1.6 | ds 7/7, nova 7/7 | first suite SHA |
| `20261129112116` | `suite.yml` | 8 | 0.1.11 | ds 8/8, nova 8/8 | clean 8-task; per-case rows |
| `20261129121418` | `suite.yml` | 8 × 2 | 0.1.12 | ds 16/16; nova 6/8 | map/idem flaky 1/2; 2 timeouts |
| `20261129132722` | `suite-long.yml` | 2 × 3 | 0.1.12 | ds 2/2; nova 2/2 | long pack, 6/6 attempts each |
| `20261129141251` | `suite.yml` | 8 × 3 | 0.1.12 | ds 7/8; nova 7/8 | scaffold 2/3; deep-merge 2/3 (+1 timeout) |
| `20261129154536` | `suite-hard.yml` | 3 | 0.1.12 | ds 3/3; nova 3/3 | hard pack first run; no timeouts |
| `20261129160542` | `suite-hard.yml` | 3 × 3 | 0.1.12 | ds 3/3; nova 3/3 | hard repeat 3; both 9/9, no flaky |
| `20261129171028` | `suite.yml` | 4 × 5 (focused) | 0.1.12 | ds 2/4; nova 2/4 | focused retry/deep-merge/map-limit/idempotent; 5/2 timeouts; different flaky sets |
| `20261129190019` | `suite-long.yml` | 2 × 3 | 0.1.12 | ds 2/2; nova 2/2 | long repeat 3 second run; both 6/6, no flaky |
| `20261129193424` | `suite.yml` | 2 × 3 (focused) | 0.1.12 | ds 2/2; nova 2/2 | focused DSH plugin tasks; both 6/6, no flaky |
| `20261129201028` | `suite-hard.yml` | 3 × 3 | 0.1.12 | ds 3/3; nova 3/3 | hard repeat 3 second run; both 9/9, no flaky |
| `20261201103038` | `suite-hard.yml` | 4 × 3 | 0.1.12 | ds 4/4; nova 3/4 | `mock-brain-settings` added; ds 12/12, nova portfolio 2/3 with one 600s timeout |
| `20261201174924` | `suite-hard.yml` | 1 (focused) | 0.1.12 | ds 1/1; nova 1/1 | `plugin-mcp-bridge` smoke; both pass, no timeouts |
| `20261201180311` | `suite-hard.yml` | 5 | 0.1.12 | ds 5/5; nova 4/5 | 5-task hard pack first run; nova `plugin-mcp-bridge` 1×600s timeout, ds clean |

## Rules

- A row is comparable only to another row with the same task count and `suiteSha256`; `--case` rows also need the same case set.
- Raw transcripts are local under `results/runs/` and gitignored; only summaries are committed.
- Focused `--case` runs are flakiness evidence, not leaderboard rows; record the case set.
- Long-pack runs use `suite-long.yml` and hard-pack runs use `suite-hard.yml`; their rows belong in their own sections, not the starter index.