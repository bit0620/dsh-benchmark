# DSH Benchmark

**中文** | [English](README.en.md)

> **大模型 Agent 自动化测试与评测平台**。用同一套检查比较模型配置，找出偶发失败，并在修改提示词或工具后复查原来能通过的任务。

[![status](https://img.shields.io/badge/status-v0.7.0%20%C2%B7%2050%20tasks%20%C2%B7%20167%20checks-d29922)](#状态)
[![npm](https://img.shields.io/npm/v/dsh-benchmark)](https://www.npmjs.com/package/dsh-benchmark)
[![validate](https://github.com/bit0620/dsh-benchmark/actions/workflows/validate.yml/badge.svg)](https://github.com/bit0620/dsh-benchmark/actions/workflows/validate.yml)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![dsh](https://img.shields.io/badge/dsh-0.2.x%20%7C%200.3.0--rc.3%2B-1f6feb)](package.json)

## 一个入口，两种用法

`dsh-benchmark` 负责选题、多模型对比和失败分析。随包安装的 [dsh-regress](https://github.com/bit0620/dsh-regress) 负责隔离执行、自动判分、基线比较和 HTML、JUnit 报告。两个命令使用同一个执行引擎。

克隆仓库后，在根目录运行以下命令。安装完成后这几步都可以离线执行，无需模型密钥。

```sh
npm ci
node run.mjs --suite all --models models.matrix.example.json --dry-run
node run.mjs regress --version
npm run verify:controls
npm run verify:mutations
```

- **比较不同模型配置**用 `node run.mjs --suite all --models models.json`。请先配置 DSH 和模型，并确认调用预算。
- **检查自己的工作流**用 `node run.mjs regress init demo` 创建示例，配置 DSH 后用 `node run.mjs regress run demo/eval.yml --junit junit.xml` 执行。安装本版本后可用 `dsh-benchmark` 代替 `node run.mjs`。

**[50 题实测复盘](docs/full-suite-review.md)** · SenseNova 6.8 Flash Lite 每题做一次，公开检查通过 48 题，事后复核通过 46 题。两处漏判已补进新版公开测试。此前的[两题重复试跑](https://github.com/bit0620/dsh-benchmark/blob/main/results/20261229050306060/pilot.md)记录了三组配置的 12 次作答。

## 怎么知道判分准不准

曾有一个实现允许导入 1.5 个订阅，原来的公开测试仍会通过。现在会逐个验证相关整数字段，并用 52 个刻意改错的答案检查公开测试能否识别这些问题。交卷后，还可把提交文件放到独立目录中运行自己的隐藏测试。

[评分复核、离线看板和回归报警](docs/scoring.md) · [断点续跑](docs/checkpoint.md)

## 评测内容

大多数 Agent benchmark 测的是社区并不使用的 harness。那个分数不能告诉你：**你自己的** DSH 配置能不能搭出合法插件、能不能在修 bug 时保住测试文件、能不能输出你要求的 JSON 形状。

DSH Benchmark 测真实运行环境：

- **真实 `dsh --profile headless`。** 不 mock 工具，不 mock 文件系统。
- **确定性检查优先。** 测试、文件、JSON 决定 pass/fail；v0.1 不用 LLM judge，因此不需要第二个模型也能复现。
- **工作区隔离。** 每个任务拿到全新的 fixture 副本。
- **证据而不是感觉。** 每次运行保存原始 JSONL、stderr、检查结果、token 和耗时。
- **一条命令比较模型。** 模型矩阵就是一个 DSH profile 的 JSON 文件。

## 状态

**源码 v0.7.0 共 6 个题包、50 道题、167 项公开检查。** 支持变异测试、私有复核、断点续跑、离线看板、逐题回归报警和配对显著性报告。[运行与复核指南](docs/benchmark-v0.5.md) · [评测设计说明](docs/评测设计说明.md) · [半主观评分卡](rubric/README.md) · [历史缺陷来源](docs/bugs.md)

用源码试算三个模型各跑三次的执行量。此命令不调用在线模型。

~~~sh
node run.mjs --suite all --models models.matrix.example.json --repeat 3 --dry-run
~~~

### 早期题包的实测记录

下列数字来自早期版本和较小的题包。原来的三个题包没有改动。单轮 8 题实验使用 dsh-regress 0.1.11，不能用这组成绩代表扩展后的 50 题。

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

各轮 task 数不同，不能直接比较。结果在 [LEADERBOARD.md](LEADERBOARD.md)，原始 transcript 保留在本地，不入库；版本说明见 [docs/release-v0.7.0.md](docs/release-v0.7.0.md)（[v0.4.1](docs/release-v0.4.1.md)、[v0.4.0](docs/release-v0.4.0.md)、[v0.3.1](docs/release-v0.3.1.md)、[v0.3.0](docs/release-v0.3.0.md)、[v0.2.0](docs/release-v0.2.0.md)）。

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
| bugs | [suite-bugs.yml](suite-bugs.yml) | 5 | Ray、Opik、阅读箱历史缺陷的简化复现 |
| data | [suite-data.yml](suite-data.yml) | 15 | 数据质量、标注、评测指标 |
| tools | [suite-tools.yml](suite-tools.yml) | 15 | 工具调用、重试、并发、流式解析 |

## 运行

在线运行需要 **DSH 0.2.x 或 0.3.0-rc.3+（< 0.4.0）**。

```sh
npm install -g @deepseek-ai/dsh
```

在仓库根目录执行以下命令，全局安装当前源码版本。运行 `node run.mjs` 时可跳过全局安装。

```sh
npm install -g .
```

在任意工作目录里运行：`models.json` 和 `results/` 读写当前目录，suite 和 fixtures 默认使用包里自带的。

每个模型可以选择一个独立的 profile，也可在矩阵中指定本地 patch。配置好 models.json 后，在源码仓库中核对模型标识。

```sh
npm run models:check -- models.json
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

`results.json` 记录 suite 的 SHA-256、DSH 版本、每个模型运行时的 dsh-regress 版本（中途变化时标记 `dshRegressChanged`）、Node 和平台，以及每个 case 的通过/耗时/token/超时；`--case` 运行记录 `caseIds`，结束时重新哈希 suite 并标记 `suiteChangedDuringRun`；`leaderboard.md` 也带同一个 SHA，便于确认一轮结果对应哪份任务定义。两轮对比用 `npm run compare -- results/a/results.json results/b/results.json`（仅仓库内可用；suite hash 不同会拒绝比较）。使用 `DSH_REGRESS_BIN` 指定其他执行引擎时，保持该版本不变。字段说明见 [docs/results-format.md](docs/results-format.md)，运行守则见 [docs/operations.md](docs/operations.md)。

需要检查别人提交的结果是否对应当前题面和 fixture 时，运行 `npm run provenance -- results/<runId>/results.json`；它会重算 suite 与 fixtures/prompts 摘要，并核对每行的 model、profile 和 envKeys，任何漂移都返回 1。跨多轮查看趋势用 `npm run trend -- results`，会按模型标记新回归、连续失败和恢复。`npm run gate` 还支持可选的 `--max-token-increase`、`--max-latency-increase` 和 `--max-segment-drop` 预算门禁，详见 [docs/scoring.md](docs/scoring.md)。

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

- **严格任务通过率**按所有重复均通过的题数计算。单次通过率另列。内置题包允许检查全部通过时进程返回非零，超时和中断仍计失败。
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

- [x] 50 道题覆盖六个题包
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
