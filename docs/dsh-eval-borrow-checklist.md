# dsh-benchmark 对标 dsh-eval 改造清单

日期：2026-12-30
对照对象：`dsh-benchmark` 源码 v0.6.0 ↔ npm `dsh-eval` v0.5.41（MIT，仅依据其 npm README；GitHub 源仓库查询时返回 404）

## 一句话结论

不换引擎、不改「真实 DSH headless + 确定性检查」的主路线。`dsh-eval` 真正值得搬的是**统计可信度**和**报告/门禁的证据等级**，不是它的 judge 或重放机制；它的 judge 校准（kappa、AUC、Brier）暂不引入。

你已有的优势保持不动：6 个题包 50 题 167 项公开检查、52 个变异体验判分、私有 holdout、断点续跑、离线看板、拒绝不同 suite/输入/版本对比、无 judge 主评分。

---

## P0-1 配对显著性与置信区间（最高优先）

**现状**：`src/analysis.mjs` 的 `comparisons()` 只算 `aOnly / bOnly / tied / delta`；单个模型有 case 级 Wilson 95%，但模型间的差值没有置信区间、p 值，也没有多重比较控制。50 题里 48 比 46 这种 2 题差很容易只是噪声。

**借鉴 dsh-eval**：配对 sign test、power floors、bootstrap 区间、Bonferroni 校正；结果分「已验证差异」和「证据不足」。

**落地**：
- 在 `src/analysis.mjs` 增加配对检验：按 case 对齐，只看不一致对 `aOnly`、`bOnly`，用精确双侧 McNemar（等价 sign test，`p = 2 × P(X ≤ min(aOnly,bOnly) | n=aOnly+bOnly, p=0.5)`，全平局 p=1）。
- 对 `delta` 增加按 case 的配对 bootstrap 95% 区间（固定 seed，可复现）。
- 给出 `evidence: 'confirmed' | 'insufficient' | 'tied'`，并在 `analysisMarkdown()` 与看板同时展示 p 值、区间和「样本功效不足」提示。
- 多模型两两比较时加 Bonferroni 校正，或另给校正后的判定列。
- 50 题单轮的硬限制写进说明：精确 sign test 下最低要 **6:0** 的单向不一致对才到 p<0.05（p=0.031）；5:0 时 p=0.0625，不显著。因此 2–4 题的差距必须标「不显著」，不要用来宣称谁更强。

**验收（`test/analysis.test.js` 补用例）**：
- 全平局 → p=1、tied；
- 6:0 → confirmed；5:0 → insufficient；
- delta 的 bootstrap 区间与手算方向一致；
- 多模型比较时校正生效；
- 不改变现有 `gate` 的「通过→失败」语义（显著性只作为报告与可选的排名门禁）。

## P0-2 成本/延迟预算门禁

**现状**：`scripts/compare-runs.mjs --gate` 只拦「原本通过、现在失败」的题和无效对比；tokens/耗时只是打印，涨 2 倍也能过门禁。

**借鉴 dsh-eval**：`--require-significance`、`--max-cost-increase`、`--max-latency-increase`，缺指标时 fail closed。

**落地**：
- `--gate` 增加可选参数：`--max-token-increase 0.1`、`--max-latency-increase 0.2`（相对基线，默认不启用，避免破坏现有 CI）。
- 质量不变、tokens 或 p95 耗时超预算 → 退出码 1；候选缺指标 → 退出码 2（无法验证），不能静默通过。
- 输出单独一节预算表：基线值、候选值、绝对增量、相对增量、PASS/FAIL。
- 先叫「token / 时间」预算，不叫成本；定价是估算，不是账单。

**验收（`test/gate.test.js` 补用例）**：
- 通过数相同但 tokens 翻倍 → gate fail；
- 超时/延迟在容差内 → pass；
- 候选缺 tokens 字段 → 拒绝判定（exit 2）；
- 未传预算参数时行为与现在完全一致。

## P1-1 独立的 provenance 校验命令

**现状**：运行和 `compare` 时会校验 `suiteSha256`、`inputsSha256`、版本漂移，但别人提交的 `results.json` 只能靠维护者手动跑；也没有一条命令把「题面、提示词、fixture、profile/模型配置」重新哈希后给出 match/mismatch。

**借鉴 dsh-eval**：`dsh eval provenance` 重算 YAML、prompt、workspace、replay 日志与覆盖参数的总摘要，打印 `match / missing / mismatch`，不匹配退出 1，支持 `--json`。

**落地**：
- 新增 `scripts/provenance.mjs` + npm script `provenance`：输入 `results.json`、suite、fixtures 目录，重算摘要；
- 校验实际生效的 overrides（profile、模型名、patch、env、timeout、repeat）是否已被结果文件记录；
- 给 `LEADERBOARD.md` 的 PR 流程加一句：维护者跑 `npm run provenance -- <results.json>`，exit 0 才合入。

**验收**：改 fixture 一个字节、改 suite、改记录里的 profile/model 任一项 → `mismatch` 且 exit 1；原样 → `match` 且 exit 0；`--json` 输出可供 CI 消费。

## P1-2 分段回归报告（tags / 题包维度）

**现状**：只有整体通过率与失败信号汇总，看不出「总通过率没变，但插件开发类全挂了」。

**借鉴 dsh-eval**：case 可声明 `tags`，报告按维度拆分；`--max-segment-drop` 防止单维度回退被整体平均掩盖。

**落地**：
- suite 的 case 增加可选 `tags`（没有则用所在 suite/类别自动归类）；
- `analysis` 增加 `bySegment`，Markdown 和看板增加分维度表；
- `--gate` 可选 `--max-segment-drop 0.02`：只比较两侧都存在的 tag；单边独有的 tag 跳过而不是算回归。

**验收**：总通过率不变但某 tag 掉 2 题 → 报告标红、可选门禁 fail；某 tag 只在一侧存在 → 跳过。

## P2-1 看板与排行榜的证据化呈现

**借鉴 dsh-eval**：对比图带配对置信区间（forest plot 思路）、排行榜标记「成本–质量前沿上被支配的配置」。

**落地**（可并入 P0-1）：看板差值加 95% 区间条；不显著的结果给灰标而不是排名；若另一配置通过率不低于它且 token/耗时更低，则标「被支配」。

## P2-2 并发隔离与异常 trial 提示（可选，改动较大）

**借鉴 dsh-eval**：每个 trial 独立工作区 + 独立 `DSH_HOME` 并发执行；合并子代理日志计入 token；用 1.5×IQR 标记 tokens/耗时/steps 异常的 trial；检查命令没能启动归为配置错误而不是模型失败。

**注意**：`dsh-benchmark` 目前没有 `DSH_HOME` 隔离也没有并发（源码里搜不到 `DSH_HOME`/`concurrency`）。这会改变「跑在真实 profile」的语义，必须做成 opt-in（`--jobs N` + 隔离的 `DSH_HOME` 拷贝），默认保持串行真实环境。先确认 dsh-regress 是否已把子代理 token 计入；没有的话，这项 token 统计会偏低。只建议在 P0/P1 完成后做。

## 明确不照搬

| dsh-eval 的做法 | 为什么不搬 |
| --- | --- |
| judge 校准（agreement、kappa、AUC、Brier） | 你当前主评分不用 LLM judge，确定性检查 + 52 个变异体更硬。将来若加 judge 车道再搬。 |
| 把 errors/timeouts 都算进分母的 pooled strict pass@1 | 超时算失败已经一致；但配额、认证、环境配置错误算成模型 0 分不公平。保留你的 `complete` 校验与 `excluded` 分类，另列 completion coverage。 |
| replay / 离线重判 / 导入外部 trace | 属于 keyless CI 与跨 harness 的后续路线，不影响当前主线。 |
| 默认并发 | 先保证与真实 profile 行为一致，再谈提速。 |

## 建议实施顺序

1. PR 1：P0-1（配对检验 + bootstrap + 功效提示 + 测试，不动 gate 语义）。
2. PR 2：P0-2 + P1-1（预算门禁、provenance 命令）。
3. PR 3：P1-2 + P2-1（tags 分段、看板证据化）。
4. 之后视需要做 P2-2。

每步都保持现有离线命令可跑：`npm run validate`、`npm run verify:controls`、`npm run verify:mutations`、`npm test`。

## 参考

- dsh-eval npm：https://www.npmjs.com/package/dsh-eval
- dsh-session-eval npm（互补的会话回溯评分，本清单未列改造项）：https://www.npmjs.com/package/dsh-session-eval
- Harbor（独立 verifier / `harbor lint` 反 reward hacking，供后续参考）：https://docs.harborframework.com/news/reward-hacking