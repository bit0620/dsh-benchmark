# DSH Benchmark v0.7.0 / 统计可信度与回归证据

v0.7.0 把报告从“通过率差值”推进到“可判断的差异”：配对 sign test、bootstrap 95% 区间、多重比较校正、成本/延迟/分维度预算门禁，以及 provenance 校验和跨轮趋势报告。50 道题、167 项公开检查与现有 runner 语义不变。

v0.7.0 makes benchmark deltas reviewable: paired sign tests, bootstrap confidence intervals, multiple-comparison correction, cost/latency/segment budgets, provenance verification and cross-run trend reports. The 50 tasks and 167 public checks are unchanged.

- GitHub: <https://github.com/bit0620/dsh-benchmark>
- npm: <https://www.npmjs.com/package/dsh-benchmark>
- 版本：`0.7.0`
- 安装：`npm install -g dsh-benchmark` 或 `npx dsh-benchmark`

## 变化 / Changes

- `analysisMarkdown` 和离线看板显示每对模型的 `aOnly` / `bOnly`、配对 delta、95% bootstrap 区间、p 值和 `confirmed` / `insufficient` / `tied` 标签；多模型时给出 Bonferroni 校正结果。
- `gate` 新增可选 `--max-token-increase`、`--max-latency-increase`、`--max-segment-drop`；缺指标 exit 2，超预算 exit 1，默认关闭时保持原行为。
- 新增 `npm run provenance -- <results.json>`：重算 suite 与 fixtures/prompts 摘要，核对 model、profile、envKeys，支持 `--json`，不匹配 exit 1。
- 新增 `npm run trend -- <目录或文件...>`：跨多轮标记新回归、连续失败和恢复。
- 排行榜和看板增加 `Cost/passed`、Pareto 前沿、被支配配置、失败信号聚类和按 tag 的分维度通过率；筛选状态按 runId 保存在本机。
- rubric 的归因证据改为按题号核对，防止把另一题的原文当作证据；新增未知题号的降分规则。

## 验证 / Verification

- `npm test`：60/60 通过。
- `npm run validate`：6 suites / 50 cases / 167 checks 通过；48 个失败原始样本、35 个参考修复、151 个子测试通过。
- `npm run verify:mutations`：52/52 检出，0 missed。
- `npm run verify:holdout`：50 个原始样本全部拒绝，50 个参考解全部通过。
- `npm run verify:controls`：50/50 负向与正向控制通过。
- `npm run check-links`：37 个 Markdown 相对链接全部可解析。
- `npm pack --dry-run`：通过。

## 兼容性 / Compatibility

- 要求 Node.js `>=20`，DSH `>=0.2.0 <0.3.0 || >=0.3.0-rc.3 <0.4.0`。
- 原有 `gate` 不传预算参数时行为不变；旧版 `results.json` 缺少 `envKeys` 时会被 provenance 标为不可验证（exit 1），这是有意的 fail-closed 行为。
