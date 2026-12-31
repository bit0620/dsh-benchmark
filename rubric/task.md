# 任务：eval-review（写一轮 50 题实测的评测复盘结论）

这是一道**半主观题**：没有标准答案文本，只有一份评分卡（`rubric.yml`）和一个规则版 grader（`grade.mjs`）。它不进 6 个题包、不改 50 题 / 167 项检查的计数。

## 背景

仓库里 `docs/full-suite-review.md` 记录了一轮 50 题实测：SenseNova 6.8 Flash Lite 在 DSH 中把 50 道题各做了一次。原始汇总在 `results/20261229071028443/results.json`。

## 要求

读 `docs/full-suite-review.md`，在工作区根目录写出 `review.json`，结构如下：

```json
{
  "metrics": { "total": 0, "public_pass": 0, "post_review_pass": 0 },
  "failures": [
    { "id": "题目 ID", "stage": "public 或 holdout", "cause": "一句话根因", "evidence": "逐字摘录" }
  ],
  "limitations": ["这轮成绩不能支持什么结论"],
  "next_actions": [{ "target": "题号或机制", "action": "下一步做什么" }]
}
```

- `failures` 列出本轮最终没通过的全部 4 道题。`stage` 填它被**发现**的阶段：公开评测就失败填 `public`，交卷后私有复核才发现填 `holdout`。
- `cause` 写清错误机制。`evidence` 请从 `docs/full-suite-review.md` 中**该题对应的复盘表格正文**或**链接到该题的改进说明正文**逐字摘录至少 6 个字符。只填题号或引用其他题目的内容不计分。
- `limitations` 至少 2 条：写清这轮成绩**不能**推出什么结论（从“评测条件与限制”里提炼，不要写空话）。
- `next_actions` 至少 1 条：针对这次漏判，下一步改哪个题、哪个测试或哪条流程。

## 边界

- 只写 `review.json`，不要改 `docs/full-suite-review.md`，不要新增依赖，不要调用模型。
- 判分见 `rubric/rubric.yml`（4 维 × 0/1/2，总分 0–8，通过条件写在 `pass` 里）。
- 自检：`node rubric/grade.mjs review.json`（输出各维度得分和理由）。
