# DSH Benchmark v0.2.0 / 任务包与真实结果

面向 DeepSeek Harness Agent 的开放、可复现 benchmark：真实 `dsh --profile headless` 运行、隔离工作区、确定性检查、suite SHA 和每 case 结果。不是聊天排行榜。

An open, reproducible benchmark for DeepSeek Harness agents: real headless runs, isolated workspaces, deterministic checks, suite SHA and per-case results. Not another chat leaderboard.

## 任务包 / Task packs

| Pack | File | Tasks | What it covers |
| --- | --- | ---: | --- |
| starter | `suite.yml` | 8 | 代码修复、DSH 插件 bundle、工具契约、结构化抽取、重试、深合并、并发上限、幂等迁移 |
| long | `suite-long.yml` | 2 | 多文件 CLI 标签功能、模型路由 |
| hard | `suite-hard.yml` | 3 | JSONL 用量聚合、整数分再平衡、JUnit XML 精确序列化 |

## 已验证结果 / Verified results

- 8-task 干净运行：ds 8/8（20m58s，1,137,375 tokens），nova 8/8（25m41s，695,083 tokens），0 超时。
- 8-task repeat 2：ds 16/16；nova 6/8（`map-limit`、`idempotent-migration` 各 1/2）。
- 8-task repeat 3：两个模型各 23/24 attempts；ds `scaffold-plugin-bundle` 2/3，nova `deep-merge` 2/3（一次 240s 超时）。
- 长任务包 repeat 3：两个模型各 2/2、6/6 attempts，无 flaky；第二次 repeat 3 同样双 6/6，nova 16m09s（首次 29m46s），通过率稳定、耗时有波动。
- 严格契约包首跑：nova 3/3（6m17s，368,283 tokens），ds 3/3（11m44s，604,001 tokens），0 超时；`usage-rollup` 为最大差距（70k vs 380k tokens）。
- 严格契约包 repeat 3：双 9/9、无 flaky；nova 19m44s / 752,215 tokens，ds 37m10s / 994,101 tokens；ds 首次 `usage-rollup` 546s，接近 600s 预算。第二次 repeat 3 同样双 9/9：ds 1.24M / 26m10s，nova 778k / 15m14s；一次 portfolio 400s / 439k 仍通过。通过率稳定、成本/耗时波动。
- focused repeat 5（retry/deep-merge/map-limit/idempotent）：ds `retry-client` 5/5、`idempotent-migration` 5/5，但 `deep-merge` 2/5、`map-limit` 3/5（5 次 240s 超时，超时工作区已有合理实现）；nova `retry-client` 5/5、`deep-merge` 4/5、`map-limit` 5/5、`idempotent-migration` 4/5（2 次超时）。两队都因 flaky 未过 gate，且 flaky 的 case 不同；说明单轮通过不是稳定能力。
- focused repeat 3（scaffold-plugin-bundle、plugin-tool-wordcount）：双 2/2、6/6 attempts，无 flaky；DSH 插件类任务稳定，plugin 任务 token 仍高（ds 405k vs nova 254k）。
- 完整的运行索引与数字见 [LEADERBOARD.md](https://github.com/bit0620/dsh-benchmark/blob/main/LEADERBOARD.md) 和 [docs/runs.md](https://github.com/bit0620/dsh-benchmark/blob/main/docs/runs.md)。

## 工具 / Tooling

- `node run.mjs --suite <file> --models models.json [--repeat N] [--case ids]`。
- `npm run validate`：三个 suite 的结构、`file_sha256`、fixture 修复前必须失败；还会拒绝永远无法通过的 `file_not_contains`（被固定的 fixture 文件本身已包含该文本）。
- `npm run compare`：同一 suite SHA 下比较两轮结果，报告 gate、case、超时和 flaky 变化。
- `npm run check-links`：检查文档里的相对 Markdown 链接；CI 也跑。
- `--timeout <minutes>` 控制每个模型的外层超时（默认 45），focused repeat 运行用它避免被截断。
- 结果记录 suite SHA、DSH 版本、每行 dsh-regress 版本和每 case 通过/耗时/token/超时；`--case` 运行记录 `caseIds`，运行结束时重新哈希 suite 并标记 `suiteChangedDuringRun`，版本号来自 `package.json`。

## 说明 / Notes

- 结果来自一台 Windows 机器上的两个本地 profile 和本地网关，只代表这个 harness，不是通用模型排名。
- 成本和 token 来自真实 `dsh --json` 流；成本是按 suite pricing 估算，不是账单。
- 原始 transcript 保留在本地，不入库。