# 50 道题的评测与复核

这份说明适用于 0.5.0 起的六题包协议。0.6.0 加强了阅读插件的公开检查，因而历史缺陷题包和全量题包的摘要均有变化。请保留旧版成绩，避免跨摘要直接对比。使用 Node.js 24 和源码中的 `run.mjs`。对比结果时先核对任务选择与输入，再看失败项，最后看耗时和用量。

## 先选题

| 题包 | 任务 | 顶层检查 | 用途 |
|---|---:|---:|---|
| [starter](../suite.yml) | 8 | 39 | 基础编程与插件 |
| [long](../suite-long.yml) | 2 | 6 | 多文件任务 |
| [hard](../suite-hard.yml) | 5 | 17 | 严格接口与边界行为 |
| [bugs](bugs.md) | 5 | 15 | Ray、Opik、阅读插件历史缺陷的简化复现 |
| [data](data-tasks.md) | 15 | 45 | 清洗、标注、评测指标与数据质量 |
| [tools](tool-tasks.md) | 15 | 45 | 工具路由、并发、重试、状态恢复与流式处理 |
| 合计 | 50 | 167 | 任何一项必需检查失败，该任务失败 |

每道新增题都包含有缺陷的代码、可见的测试和明确的预期行为。三项顶层检查分别执行测试、核对测试文件摘要、核对包配置摘要。测试文件内的多个断言只计为一项命令检查。所有题均为公开练习，不能假设模型从未见过它们。

## 不调用模型也能验证题库

[检查评分是否可靠](scoring.md)介绍定向变异、隐藏测试、离线看板和回归报警。[断点续跑](checkpoint.md)适合有中断风险的长任务。

在源码仓库根目录运行 `npm ci`，会同时安装 dsh-regress 0.1.14。以下命令可以离线执行。

```sh
npm test
npm run validate
node run.mjs --suite all --models models.matrix.example.json --repeat 3 --dry-run
npm run verify:controls
```

用 `node run.mjs regress --version` 核对执行引擎。默认使用项目依赖，忽略全局安装的版本。如需测试本地引擎源码，可以在本次 PowerShell 会话指定同级源码入口。该设置对矩阵和回归子命令均生效。

```powershell
$env:DSH_REGRESS_BIN = (Resolve-Path '../dsh-regress/bin/dsh-regress.js').Path
```

- `validate` 逐一检查六组题目和固定文件。48 个样本可以直接运行 Node 测试。另两题需要模型创建插件或产出日志报告。新增 35 题还会在独立副本中装入参考解，要求相同数量的测试全部通过。
- `verify:controls` 用本地适配器驱动真实的 dsh-regress 命令行，每题分别验证未修改样本与已知可行解。旧 15 题取自经过检查的历史通过产物，新 35 题使用独立编写的参考解。两组的预期通过数分别是 0/50 和 50/50。脚本打印临时证据目录。参考解只在源码仓库的 test 目录中，npm 包和模型工作区不包含答案。
- `--dry-run` 只读题目及矩阵，计算任务数、检查数和计划执行次数。三组配置、50 道题、每题三次共 450 次，实际请求数还取决于每次 Agent 执行的步数。预检不证明服务可调用。

## 比较三个到五个模型

复制 [三模型模板](../models.matrix.example.json) 到本机未被 Git 跟踪的 `models.json`，填入自己的 DSH profile，可按需增加行。已有矩阵时使用新文件并传 `--models`。默认读取工作目录中的 models.json。示例文件本身只能试算。

```json
[
  { "name": "A", "profile": "bench-a", "expectedProvider": "provider-a", "expectedModel": "model-a" },
  { "name": "B", "profile": "bench-b", "pricing": { "inputPerMTok": 0.4, "outputPerMTok": 1.2 } },
  { "name": "C", "profile": "headless", "patch": "local-c.yml" }
]
```

`patch` 可选，路径相对于模型矩阵文件。通过 DSH 的 `--patch` 叠加配置，无需改全局 profile。只使用自己审核过的本地配置。每行可单独提供按百万 token 计的 `pricing`，可选 `cacheReadPerMTok`。上面的数字仅演示格式。省略时使用题包的统一估算单价，只能作同一计价假设下的比较。真实结算以提供商记录为准。

```sh
npm run models:check -- models.json
node run.mjs --suite suite-bugs.yml --case bug-ray-batcher,bug-inbox-schema --repeat 2 --dry-run
node run.mjs --suite suite-bugs.yml --case bug-ray-batcher,bug-inbox-schema --repeat 2 --timeout 26
```

`models:check` 读取 DSH 合成配置，只打印声明的 provider 和 model，遇到重复组合返回非零。配置含动态表达式时可能无法读取。提供 `expectedProvider` 或 `expectedModel` 后，正式运行也会在启动前校验指定值。配置名不能证明网关背后的权重版本。用同一个模型比较两种提示词时，应将其报告为两组配置。

最后一条命令会调用模型，可能消耗额度。保持原始套件不变，先用相同少量任务确认工具和权限可用。全量运行选 `--suite all`，按模型逐个执行，预算要覆盖每个模型的所有尝试。默认每模型外部上限为 45 分钟，完整 50 题往往需要上调。单个任务的超时另由 YAML 控制。可加 `--strict` 让 CI 在任何模型未通过时退出 1。输入或评测器异常退出 2。默认模式允许测得失败成绩后继续产出报告。

## 看懂成绩

- **任务通过率**按题计算。同一题三次中只要一次失败，这道题就不能通过。表中 95% Wilson 区间使用任务数作为分母，只描述当前题集的二项比例不确定性。题目未经随机抽样，题目之间也可能相关，不能将区间解释为所有线上业务的保证。
- **单次成功率**计算首次执行成功的样本数与样本总数之比，跳过和诊断性重试不计入。重复实验中同一题既有成功又有失败，记为不稳定。每次样本耗时的 p50、p95 采用最近秩法，包含已超时的样本。总用量保留所有实际尝试。
- **失败信号**每个失败尝试归入一个主要类别。优先区分取消、准备/模型/检查超时、启动错误、服务额度、限流和鉴权问题，再看固定文件改动、JSON 失败、测试断言、语法错误、工具错误、其他命令或文件检查。已知断言失败优先于中间工具报错。工具错误单独计数，可能包含模型探索时执行的失败命令。旧结果缺少阶段时保留 timeout-unknown。逐题的 failedChecks 保留全部检查类型计数，原始日志留在本机。
- **成对比较**按题目 ID 对齐，显示仅 A 通过、仅 B 通过、两者相同以及严格通过率之差。输入或评测器中途变化、任务不全、跳过、两行重复次数不同等情况不作配对。两道题的试跑仅供排查，多次运行同一道题不能增加独立题目数。

鉴权、额度、限流、准备或启动异常，以及缺失样本的运行会保留诊断信息，并在表中标为 excluded。它们不参与排名、区间和成对比较。正常启动后在规定时间内没有完成任务仍属于一次失败。CLI 在运行数据不完整时返回 2，即使没有开启 `--strict`。

## 重算历史记录

```sh
npm run analyze -- results/20261129141251/results.json
npm run compare -- results/a/results.json results/b/results.json
```

第一条读取本地同一 runId 的原始记录，校验原始运行编号、任务结论、token 和总判定，在摘要旁写出 analysis.json 与 analysis.md。可用第二个参数传入原始目录。不会启动模型或改写已有成绩。历史原始目录未随 Git 分发。

第二条比较不同时间的同一配置。题目文件摘要、选中的输入文件摘要、任务 ID、重复次数、DSH 和评测器版本应一致。旧结果双方都没有 inputsSha256 时，只能比较已有信息。原始结果、环境配置和工作目录可能包含敏感内容，分享前应审查。
