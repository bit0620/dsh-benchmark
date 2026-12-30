# eval-review 评分校验记录（脚本生成）

```sh
node rubric/verify.mjs --report
```

每条答案重复评分 3 次；重复结果完全一致 = “稳定”一栏为是。

## 1. 5 条已知答案

| 答案 | 说明 | 数字 | 归因 | 边界 | 建议 | 总分 | 判定 | 稳定 | 与预期一致 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- | --- |
| `a1-perfect.json` | 满分答案：4 条归因、3 条边界、建议都到位 | 2 | 2 | 2 | 2 | 8/8 | PASS | 是 | 是 |
| `a2-one-boundary.json` | 只写了 1 条边界（单配置单轮） | 2 | 2 | 1 | 2 | 7/8 | PASS | 是 | 是 |
| `a3-wrong-stage.json` | 把 bug-opik-verdict 的发现阶段写成 public | 2 | 1 | 2 | 2 | 7/8 | PASS | 是 | 是 |
| `a4-ignored-holdout.json` | 只看公开成绩：复核后仍写 48，漏 2 道 holdout 题 | 1 | 0 | 1 | 2 | 4/8 | FAIL | 是 | 是 |
| `a5-counterexample.json` | 反例：数字对、话术顺，但根因全是编的、证据不存在、建议空泛 | 2 | 0 | 0 | 1 | 3/8 | FAIL | 是 | 是 |

## 2. 改坏 1 处：分数是否降档

| 变异 | 改了什么 | 总分变化 | 判定变化 |
| --- | --- | --- | --- |
| `m1-wrong-post-review-pass.json` | 满分答案改 1 个数字：post_review_pass 46→48 | 8→7 | PASS→FAIL |
| `m2-fabricated-evidence.json` | 满分答案改 1 条证据：删掉“UTF-16”使引文不再逐字 | 8→7 | PASS→PASS |
| `m3-overclaim.json` | 满分答案加 1 句越界断言：“可以据此排名” | 8→6 | PASS→FAIL |

## 3. 结论与局限

- 5 条已知答案全部与 `expected.json` 一致，3 条变异总分都低于满分答案；m1、m3 把 PASS 拉成 FAIL，m2 只降 1 分、仍 PASS。
- 判定是规则版，天然稳定；它证明的是“评分卡能区分这 8 份已知样本”，不是“评分卡与独立人工评审一致”。后者需要 W4 用 LLM Judge / 人工双评再校准。
- 关键词锚点会误杀同义改写（例如把“超时”写成“跑超了”）；`rubric.yml` 的 `cause_any` / `any` / `overclaim_any` 是唯一改口径的地方。
