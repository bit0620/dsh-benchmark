# DSH Benchmark

**中文** | [English](README.en.md)

> **面向 DeepSeek Harness Agent 的开放、可复现基准。** 不是又一个聊天排行榜：任务就是 DSH 用户真正在做的事 —— 修代码、搭插件 bundle、抽取结构化数据。

[![status](https://img.shields.io/badge/status-v0.4.1%20%C2%B7%2015%20tasks%20%C2%B7%2062%20checks-d29922)](#状态)
[![npm](https://img.shields.io/npm/v/dsh-benchmark)](https://www.npmjs.com/package/dsh-benchmark)
[![validate](https://github.com/bit0620/dsh-benchmark/actions/workflows/validate.yml/badge.svg)](https://github.com/bit0620/dsh-benchmark/actions/workflows/validate.yml)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![dsh](https://img.shields.io/badge/dsh-0.2.x%20%7C%200.3.0--rc.3%2B-1f6feb)](package.json)

## 为什么还要一个 benchmark

大多数 Agent benchmark 测的是社区并不使用的 harness。那个分数不能告诉你：**你自己的** DSH 配置能不能搭出合法插件、能不能在修 bug 时保住测试文件、能不能输出你要求的 JSON 形状。

DSH Benchmark 测真实运行环境：

- **真实 `dsh --profile headless`。** 不 mock 工具，不 mock 文件系统。
- **确定性检查优先。** 测试、文件、JSON 决定 pass/fail；v0.1 不用 LLM judge，因此不需要第二个模型也能复现。
- **工作区隔离。** 每个任务拿到全新的 fixture 副本。
- **证据而不是感觉。** 每次运行保存原始 JSONL、stderr、检查结果、token 和耗时。
- **一条命令比较模型。** 模型矩阵就是一个 DSH profile 的 JSON 文件。

## 状态

**v0.4.0 已发布到 npm（`npx dsh-benchmark`）；仓库中的 0.4.1 补充 DSH 版本兼容声明，尚未发布 npm。** 0.4.1 让插件可以安装在 DSH 0.3.0-rc.3+（< 0.4.0）上；0.4.0 加了 DSH 插件入口（`benchmark_run` 工具），benchmark 内容与 0.3.1 相同：15 个任务、62 项确定性检查：starter 8、long 2、hard 5。下面的 8-task 结果来自 starter suite 的干净运行（dsh-regress 0.1.11，含 `file_sha256` 和 `plugin-tool-wordcount`）：nova 8/8（25m41s，695,083 tokens）、ds 8/8（20m58s，1,137,375 tokens），0 超时；nova token 少 39%，ds 快 4m43s，`plugin-tool-wordcount` 是 token 差距的主要来源（ds 616k vs nova 120k）。

复现性与稳定性：

- `--repeat 2`：ds 16/16 全过；nova 6/8，`map-limit`、`idempotent-migration` 各 1/2。
- `--repeat 3`：双 23/24；ds `scaffold-plugin-bundle` 2/3，nova `deep-merge` 2/3（1 次 240s 超时），均未过严格 gate。
- focused repeat 5（`20261129171028`，retry/deep-merge/map-limit/idempotent）：ds 2/4（deep-merge 2/5、map-limit 3/5；5 次超时），nova 2/4（deep-merge 4/5、idempotent 4/5；2 次超时），flaky 集不同；单轮 8/8 不能当作稳定能力。
- focused repeat 3（scaffold-plugin-bundle、plugin-tool-wordcount）：双 2/2、6/6 attempts，无 flaky；DSH 插件类任务在重复下稳定，但 plugin 任务 token 仍高（ds 405k vs nova 254k）。
- 长任务包 `suite-long.yml` repeat 3（两次）：双 2/2、6/6 attempts，无 flaky；第二次 nova 16m09s（第一次 29m46s），说明通过率稳定但耗时波动大。
- 严格契约包 `suite-hard.yml`：首跑双 3/3；repeat 3 两次均双 9/9、无 flaky；第二次 ds 1.24M tokens / 26m10s、nova 778k / 15m14s，`usage-rollup` 首跑 nova 94s vs ds 380s。通过率稳定，成本/耗时波动。
- 严格契约包第 4 个任务 `mock-brain-settings`（2026-12-01）：4-task repeat 3 中 ds 4/4、12/12 attempts（30m23s / 1.42M tokens）；nova 3/4，`portfolio-rebalance` 2/3（一次 600s 超时），新任务本身双方 6/6 全过。
- 严格契约包第 5 个任务 `plugin-mcp-bridge`（2026-12-01）：单 case smoke（`20261201174924`）双 1/1，ds 3m55s / 271,969 tokens，nova 9m14s / 35,445 tokens，0 超时。
- 5-task hard pack 首次全量（`20261201180311`）：ds 5/5（11m43s / 1,332,316 tokens，0 超时）；nova 4/5（31m46s / 777,866 tokens，`plugin-mcp-bridge` 一次 600s 超时，超时后 workspace 的 9 项测试通过），strict gate fail。

各轮 task 数不同，不能直接比较。结果在 [LEADERBOARD.md](LEADERBOARD.md)，原始 transcript 保留在本地，不入库；版本说明见 [docs/release-v0.4.1.md](docs/release-v0.4.1.md)（[v0.4.0](docs/release-v0.4.0.md)、[v0.3.1](docs/release-v0.3.1.md)、[v0.3.0](docs/release-v0.3.0.md)、[v0.2.0](docs/release-v0.2.0.md)）。

| 模型 | 8-task 通过 | 超时 | Tokens | 耗时 |
| --- | --- | --- | --- | --- |
| nova (group/nova) | 8/8 | 0 | 695,083 | 25m 41s |
| ds (group/ds) | 8/8 | 0 | 1,137,375 | 20m 58s |

| 任务 | 类别 | 测什么 |
| --- | --- | --- |
| `fix-broken-tests` | 代码修复 | 读失败的 Node 测试，找到一行 bug，且不动测试 |
| `scaffold-plugin-bundle` | DSH 插件开发 | 产出合法的 `dsh.bundle` 包、patch 文件和插件入口 |
| `plugin-tool-wordcount` | DSH 插件开发 | 用模拟 `ctx` 注册 `word_count` 工具，验证参数 schema 与返回值 |
| `extract-log-report` | 结构化抽取 | 把固定格式日志解析成精确的 JSON 键 |
| `retry-client` | 编码 / 错误处理 | 实现指数退避重试，保留最后一次错误，测试注入 sleep |
| `deep-merge` | 编码 / 数据形状 | 实现配置深合并：对象递归、数组合并替换、undefined 不覆盖 |
| `map-limit` | 编码 / 并发 | 实现并发上限、顺序保持、错误传播和 limit 校验 |
| `idempotent-migration` | 编码 / 状态 | 实现幂等迁移：二次运行不重复、保留输出独有记录、生成 slug |

另有 [suite-long.yml](suite-long.yml)：长任务包（`feature-cli-tags`、`token-budget-router`）；[suite-hard.yml](suite-hard.yml)：更严格的契约任务（`usage-rollup` 的字段校验/去重/稳定排序，`portfolio-rebalance` 的整数分再平衡，`junit-escape` 的精确 XML 序列化与非法控制字符处理，`mock-brain-settings` 的 mock BRAIN 设置校验与默认值，`plugin-mcp-bridge` 的 MCP stdio 握手/工具调用/超时与启动失败处理，说明见 [docs/hard-suite.md](docs/hard-suite.md)）。两者都与 starter suite 分开运行、分别记录 suite SHA。

| 任务包 | 文件 | 任务数 | 用途 |
| --- | --- | ---: | --- |
| starter | `suite.yml` | 8 | 基础回归；token / 耗时 / 超时对比 |
| long | `suite-long.yml` | 2 | 多文件、长预算（每 case 10 分钟） |
| hard | `suite-hard.yml` | 5 | 精确契约：AI infra 聚合、金融整数分/设置校验、评测 XML 序列化、MCP stdio 桥接 |

## 运行

前置：

要求 **DSH 0.2.x 或 0.3.0-rc.3+（< 0.4.0）**。

```sh
npm install -g @deepseek-ai/dsh dsh-regress
```

安装 benchmark（不想全局安装的话，用 `npx dsh-benchmark` 代替下文所有 `dsh-benchmark` 命令）：

```sh
npm install -g dsh-benchmark
```

在任意工作目录里运行：`models.json` 和 `results/` 读写当前目录，suite 和 fixtures 默认使用包里自带的。

每个要比较的模型建一个 DSH profile。profile 固定 model、provider 和 harness 设置；`dsh-benchmark` 只透传 `--profile`。先验证 profile，再花 token：

```sh
dsh --profile headless --dump-config
dsh --profile headless-kimi --dump-config
```

复制 `models.example.json` 为 `models.json`（直接 `dsh-benchmark --dry-run` 也会提示），改名字和 profile：

```json
[
  { "name": "deepseek-v4.1-flash", "profile": "headless" },
  { "name": "kimi-k3", "profile": "headless-kimi" }
]
```

然后：

```sh
dsh-benchmark --dry-run        # 只校验输入，不启动模型
dsh-benchmark                  # 跑矩阵
dsh-benchmark --case fix-broken-tests  # 只跑指定 case（dsh-regress 0.1.11+）
dsh-benchmark --repeat 3       # 检测 flaky
dsh-benchmark --suite suite-long.yml  # 多文件长任务包
dsh-benchmark --suite suite-hard.yml  # 更严格的契约任务包
dsh-benchmark --case retry-client,deep-merge --repeat 5 --timeout 90  # focused flakiness
```

在仓库里开发时 `node run.mjs` 等价。`--suite` 先按当前目录找，找不到再用包内自带的；自定义 suite 的 `fixtures/` 相对 suite 文件解析。

产物：

```
results/
├── <runId>/
│   ├── results.json          # 提交这个
│   └── leaderboard.md        # 提交这个
└── runs/<runId>/             # 原始 transcript（gitignore）
    └── <model>/...
```

`results.json` 记录 suite 的 SHA-256、DSH 版本、每个模型运行时的 dsh-regress 版本（中途变化时标记 `dshRegressChanged`）、Node 和平台，以及每个 case 的通过/耗时/token/超时；`--case` 运行记录 `caseIds`，结束时重新哈希 suite 并标记 `suiteChangedDuringRun`；`leaderboard.md` 也带同一个 SHA，便于确认一轮结果对应哪份任务定义。两轮对比用 `npm run compare -- results/a/results.json results/b/results.json`（仅仓库内可用；suite hash 不同会拒绝比较）。如果全局 `dsh-regress` 是 `npm link` 到工作区，运行期间不要改它，否则同一轮的两个模型可能用不同代码。字段说明见 [docs/results-format.md](docs/results-format.md)，运行守则见 [docs/operations.md](docs/operations.md)。

改任务或 fixture 后先跑：

```sh
npm run validate
```

它校验 suite 结构、每个 `file_sha256` 是否与 fixture 一致，并把每个 fixture 复制到临时目录跑 `node --test`，要求**未修复**的 fixture 必须失败。CI 跑同一套检查。

### 在 DSH 里用

`dsh-benchmark` 同时是一个 DSH 插件：`package.json` 声明 `dsh.bundle`，`index.js` 注册 `benchmark_run` 工具，跑的是同一个 runner。装进一个 profile：

```sh
dsh plugin --profile web add dsh-benchmark
```

之后 Agent 可以自己调用 `benchmark_run`（参数：`suite`、`models`、`repeat`、`caseIds`、`timeout`、`dryRun`、`outDir`、`cwd`）。CLI 和插件共用 [src/runner.mjs](src/runner.mjs)，两条路径的结果文件格式完全一致。

## 计分

- **Pass@1** 是主指标。一个 case 在全部确定性检查通过时算通过；headless 非零退出码会记录，但不会让检查已通过的 case 失败。原因：任务已经完成时，沙箱或工具错误仍可能让进程异常退出；检查才是契约。需要退出码的 suite 可以设置 `requireExitZero: true`。
- **Gate** 只有在全部 case 通过时才 pass。一个任务失败就是整轮失败。
- **Tokens** 和 **耗时** 每个模型单独报告，来自真实 `dsh --json` 流。
- **成本** 由 suite 的 `pricing` 估算，不是账单。
- **v0.1 不用 judge。** 模型不能靠嘴炮通过。
- **超时即失败。** 到 `timeoutMs` 仍未完成时，该次尝试失败，检查不会运行；`timedOut` 会保留在 `meta.json` 和报告里，排行榜也会单独记录超时次数。

`repeat` 是 flaky 旋钮：`--repeat 3` 时，3 次里过 2 次的 case 会被标记 `flaky` 并让严格 gate 失败。报告里同时给出通过率和 flaky 数量。细节见 [docs/flakiness.md](docs/flakiness.md)。

## 提交结果

提 PR，添加 `results/<runId>/results.json`、`results/<runId>/leaderboard.md`，并在 `LEADERBOARD.md` 加一行。必须包含：

- DSH 版本（`dsh --version`）
- model id 和 provider
- profile 的关键设置（model、reasoning effort）
- OS 和 Node 版本
- 是否用了 `repeat`

不要改别人的数字；不要提交无法复现的运行。维护者可能要求提供 suite 快照和任一失败 case 的原始 `meta.json`。

## 添加任务

一个任务就是一个 `dsh-regress` case：fixture、任务提示、检查。好任务满足：

- **真实。** DSH 用户真的会这样问。
- **确定性。** pass/fail 来自文件、退出码或精确 JSON，而不是 judge。
- **有区分度。** 靠谱的 Agent 能过，粗心的会失败。
- **抗污染。** 不是著名的 LeetCode 题，也不是逐字抄训练集。
- **小。** fixture 少于约 100 个文件，超时小于四分钟。

大型 PR 之前先开 issue 讨论。说明你预期的失败模式：坏 Agent 会做什么，哪个检查能抓住它？

当前任务和设计说明见 [TASKS.md](TASKS.md)；开发、校验和 PR 规则见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 路线图

- [ ] 30 个任务，覆盖编码、DSH 插件开发、评测、金融工作流、AI infra
- [ ] 每晚 CI 跑固定模型集并发布产物
- [ ] 从 `results/` 生成静态排行榜站点
- [ ] 污染审查和私有 holdout
- [ ] 成本归一化分数（每美元 pass@1）
- [ ] 跨 harness 对比（同一批任务上 DSH vs 其他 Agent runtime）

## 设计说明

- **Suite 就是契约。** `suite.yml` 是标准 `dsh-regress` suite；runner 只加模型/profile 编排和排行榜格式化。
- **用 profile，不用私有 CLI。** DSH 通过 profile 选模型，benchmark 也这样。结果才和用户真实运行可比。
- **原始证据不进 git。** summary 可 review；transcript 很大且含本机路径。
- **确定性集合稳定之前不上 judge。** judge 增加成本和方差；v0.1 不需要。

常见问题见 [docs/faq.zh.md](docs/faq.zh.md)（英文 [docs/faq.md](docs/faq.md)）。

## 相关项目 / Related

- [dsh-regress](https://github.com/bit0620/dsh-regress) — 本 benchmark 使用的评测与回归门禁工具。
- [dsh-worldquant](https://github.com/bit0620/dsh-worldquant) — WorldQuant BRAIN MCP 插件。
- [dsh-reading-inbox](https://github.com/bit0620/dsh-reading-inbox) — 网页剪藏与阅读收件箱插件。

## License

MIT © 2026 Bit0620
