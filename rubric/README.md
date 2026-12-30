# eval-review · 半主观题的评分卡与规则 grader

这是一道**半主观任务**的评测包：没有 `node --test` 可以判的代码答案，只有一份 0/1/2 评分卡（`rubric.yml`）和一个不调用模型的规则 grader（`grade.mjs`）。

它**不进** `src/suites.mjs` 的 `packs`，所以 50 题 / 167 项公开检查 / `npm run validate` 的 50 与 35 断言都不变。

## 目录

| 文件 | 作用 |
| --- | --- |
| `task.md` | 给被测 Agent 的任务提示：读 `docs/full-suite-review.md`，写 `review.json` |
| `rubric.yml` | 4 个维度 × 0/1/2 档、判定依据、通过条件、关键词锚点 |
| `grade.mjs` | 规则 grader：`node rubric/grade.mjs <review.json>`，可加 `--json` |
| `answers/` | 5 条已知答案（a1 满分 … a5 反例） |
| `mutations/` | 满分答案上改坏 1 处的 3 份变异 |
| `expected.json` | 8 份样本的期望分数与判定 |
| `verify.mjs` | 校验：每条重复 3 次结果一致、与 expected 一致、变异降分；`--report` 写出 `report.md` |
| `report.md` | 最近一次校验结果（脚本生成） |

## 怎么跑

```sh
node rubric/grade.mjs rubric/answers/a1-perfect.json          # 给单份答案打分
node rubric/verify.mjs --report                                # 校验 8 份样本并刷新 report.md
node --test test/rubric.test.js                                # 同一套校验作为常驻测试
```

不需要模型密钥，全部离线。

## 评分卡（总分 0–8）

| 维度 | 看什么 | 2 分 | 1 分 | 0 分 |
| --- | --- | --- | --- | --- |
| 数字准确 `factual_accuracy` | 三个数字是否与文档一致 | 50 / 48 / 46 全对 | 恰两个对 | ≤1 个对 |
| 归因准确 `attribution` | 4 条失败的 id、发现阶段、根因机制、逐字证据 | 4 条全对 | 恰 3 条 | ≤2 条 |
| 结论边界 `boundaries` | limitations 是否写出“不能推出什么” | 覆盖 ≥2 条边界且无越界断言 | 覆盖 1 条 | 0 条或有越界断言 |
| 可执行建议 `actionable` | next_actions 是否指向具体题号/机制 | ≥1 条具体可执行 | 有但全是空话 | 没有 |

通过条件：**总分 ≥6，每维 ≥1，数字维度必须满分**。

三条边界点：① 只有一组配置、每题一次 → 不能判断稳定性或排名；② 开跑前未封存全套私有测试 → 只用于事后分析，不是正式盲测；③ 复核后才改了两处公开测试 → 题库摘要变化，重放只验证修复，不改写历史分数。

## 已知局限（写简历/面试时照实说）

- 关键词锚点是**代理指标**：把“超时”写成“跑超了”会被误判为 0，需要往 `cause_any` / `any` 里补同义词。
- `actionable` 本质半主观，规则版只能兜住“有没有指向具体题号或机制”，判断不了建议是否真有效。
- 5 条已知答案 + 3 条变异只能证明“评分卡能区分这 8 份已知样本”，**不等于**与独立人工/LLM 评审一致。后者是 W4 LLM-as-a-Judge 校准要做的（用这里的规则分当 gold，再和模型裁判比一致率与 Kappa）。
- 没有真实调用任何模型；`answers/` 是作者手写的样例，不是某个模型的真实输出。