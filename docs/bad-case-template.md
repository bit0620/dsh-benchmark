# Bad case 模板（W4–W6 共用）

只维护这一处格式；W4（Judge 不一致样例）、W5（RAG 失败分层）、W6（失败 trace 归因）都往这里填。

**三条规则**

1. 一题/一条不一致/一条 trace 一条记录，不要合并写。
2. 只写能被复核的事实：`evidence` 必须指到文件行号、检查名或命令输出片段；不写“看起来像”。
3. `status` 必须闭环：`open` → 改完填 `fix` 与 `retest` → `fixed`；决定不修写 `wontfix` + 原因。

## 空白模板（复制这一段）

```yaml
id: BC-YYYYMMDD-NN          # 日期 + 序号
date: YYYY-MM-DD
source: ""                  # runId / 题包 / 评测集版本 / JD 原话出处
case_id: ""                 # 题目 ID 或样本 ID
input: ""                   # 输入摘要（不贴全文）
expected: ""                # 期望行为 / 期望评分
actual: ""                  # 实际行为 / 实际输出
evidence: []                # 证据行：文件:行号 / 检查名 / 命令输出片段
layer: ""                   # 归因环节，取值见下
root_cause: ""              # 一句话根因（机制，不是现象）
impact: ""                  # 影响：分数 / 漏判 / 误判 / 成本 / 延迟
priority: P0                # P0 必须修 / P1 本周修 / P2 记录
status: open                # open | fixed | wontfix
fix: ""                     # 改了什么（文件 + 一句话）
retest: ""                  # 复测命令 + 结果
related: []                 # 关联 PR / issue / 文档链接
```

`layer` 取值（按发现位置选一个最贴近的）：

| 取值 | 含义 |
| --- | --- |
| `understand` | 没读懂题面/任务要求 |
| `implement` | 实现写错（逻辑、边界、类型） |
| `contract` | 接口/协议契约不符（字段、schema、顺序） |
| `test_or_grading` | 测试或判分本身的问题：漏判、误判、时限掩盖边界 |
| `env` | 环境、依赖、超时、权限 |
| `data` | 评测数据问题：重复、缺失、泄漏、标注冲突 |
| `prompt` | 提示词 / rubric 写法导致的偏差 |
| `retrieval` | 检索没召回、排序错、上下文被截（W5） |
| `tool_call` | 工具参数、调用顺序、超时、重试（W6） |
| `delivery` | 结果交付格式/内容不对 |

## 样例（已填）：BC-20261229-04 `tool-safe-retry` 公开测试漏判

```yaml
id: BC-20261229-04
date: 2026-12-29
source: "docs/full-suite-review.md；run 20261229071028443 + 事后私有复核"
case_id: tool-safe-retry
input: "题目最多允许调用 4 次；公开测试剩余时间 800 毫秒"
expected: "第 4 次失败后不再发起调用（重试上限生效）"
actual: "模型代码在第 4 次失败后仍允许发起第 5 次；公开测试当时全过"
evidence:
  - "docs/full-suite-review.md:10 代码在第 4 次失败后仍允许发起第 5 次，旧测试恰好被剩余时间限制挡住。"
  - "docs/full-suite-review.md:15 第 4 次失败后的退避时间为 800 毫秒，执行还需预留 50 毫秒。"
layer: test_or_grading
root_cause: "测试剩余时间 800 毫秒恰好把第 5 次调用挡在断言之前，重试上限的检查没有真正生效"
impact: "公开测试漏判 1 道题（48/50 里 1 题本应失败）"
priority: P0
status: fixed
fix: "fixtures/tool-safe-retry/test/index.test.js 把剩余时间从 800 毫秒提高到 2,000 毫秒"
retest: "npm run verify:mutations：指定变异检出 50/52 → 52/52；独立目录重放该答案，新测试触发断言失败"
related: ["docs/scoring.md", "docs/full-suite-review.md"]
```