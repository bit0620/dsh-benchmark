# 如何检查评分是否可靠

一套题能拦住最初的错误，也可能放过只修对一半的答案。阅读插件有个例子。题目要求导入数量为整数，早期测试会拒绝字符串 `"0"`，却允许把 `feedsImported` 写成 `1.5`。现在逐个检查导入数量、跳过数量、订阅数量、规则数量、统计总量和未读数量。

以下命令从源码仓库根目录运行。推荐 Node.js 24。除实际模型评测外，都可在安装依赖后离线执行。

安装本版本后也可直接调用 `dsh-benchmark checkpoint`、`dsh-benchmark holdout`、`dsh-benchmark dashboard` 和 `dsh-benchmark gate`。参数与下文对应的 npm 命令相同，省去 `--` 分隔符。含有参考解的校验步骤只能在源码仓库运行。

## 1. 故意改错，确认测试会报警

```sh
npm ci
npm run validate
npm run verify:controls
npm run verify:mutations
```

- `validate` 核对题包和固定文件，运行原始样本与新增题的参考解。
- `verify:controls` 通过实际安装的 dsh-regress 对全部 50 题执行两次。未修改样本应为 0/50，已知可行解应为 50/50、167/167。
- `verify:mutations` 在 35 道新题的参考解上逐一注入 52 个指定错误，包括把计数放宽为小数、把超时预算用完、遗漏尾批、错误处理同分等。每次只替换一处。未检出返回 1。参考解不通过、替换位置不唯一、子测试数量变化、超时、语法错误或非断言崩溃返回 2。

旧版阅读插件的六个计数类型变异只拦住 1 个，修正后拦住 6 个。[50 题实测](full-suite-review.md)又发现两类漏判，补上后，52 个指定变异均能检出。此结果只针对所选变异，不能外推到任意代码错误。35 道题、52 个变异和 167 项公开检查是不同统计单位。

## 2. 交卷后再运行隐藏测试

每个私有测试按 `holdout/<题目 ID>.test.mjs` 保存。本地测试目录由 Git 忽略，也不进入 npm 包。其他机器需要自己准备对应的私有文件。可以把下方的 `holdout` 换成工作区外的私有目录。保护测试内容时，应给作答进程使用独立账户或隔离环境，并在它退出后再挂载私有目录。

```sh
npm run verify:holdout -- holdout
npm run holdout -- results/<runId>/results.json holdout
npm run dashboard -- results/<runId>/results.json results/<runId>/holdout.json
```

第一步用同一批隐藏测试分别检验原始样本和参考解。每道题的原始样本必须触发断言失败，参考解必须通过，子测试数必须相同。复核前记录测试集摘要。若要做正式盲测，请在模型运行前固定测试集和规则，保存摘要，再确认复核时使用了同一批文件。

第二步校验所选题目、输入摘要、重复次数和本机原始结果的对应关系。仅支持六个内置题包及其子集。每次通过公开测试的作答都只复制任务指定的提交文件，在新目录中加入测试并执行。输入文件集合见 [提交文件表](../src/submissions.mjs)，新增题只取 `src/index.js`。新版本收集公开结果时还为通过的提交保存摘要，手改提交后拒绝复核。之前缺少提交摘要的结果会提示警告，并标明 `submissionHashesVerified: false`。每次复核都会为提交的当前内容计算摘要。

- 公开测试已失败的作答保留原判。复核失败只能减少通过题数。重复执行时，整题仍要求每次都通过。
- 若隐藏测试发生启动异常、意外退出、超时或测试被跳过，该配置的最终通过数留空。先检查运行环境和提交文件是否完整。复核脚本返回 2 表示需要排查，1 表示发现新增失败，0 表示通过复核。
- 结果写入同目录的 `holdout.json`，保留原 `results.json` 和工作目录。将来更换私有测试集时请另存上一份复核结果。只比较使用相同题目、输入和私有测试摘要的结果。
- 复核运行的是实际提交代码。脚本限制文件读写范围、使用独立临时目录、减少继承的环境变量并设置单次超时。Node.js 权限机制无法提供完整系统隔离。来自陌生来源的代码应在隔离环境中复核。

第三步生成离线 `dashboard.html`。点击类别查看每道题，选择“复核未通过”查找公开测试放过的错误。可按耗时或 Token 排序。只看公开成绩时，省略最后一个参数即可。

若要了解超时的原因，可以在第二步命令末尾追加 `--diagnose-timeouts`。仅对历史缺陷、工具和数据题中作答阶段超时的任务，在新目录重新测试残留的 `src/index.js`。单独记录公开和私有代码测试是否通过，不恢复分数、不重算完整性检查，也不调用模型。补测通过不能证明模型在时限内已完成交付。

## 3. 区分回归和无效对比

```sh
npm run compare -- results/baseline/results.json results/current/results.json
npm run gate -- results/baseline/results.json results/current/results.json
```

`compare` 展示差异。`gate` 可接在 CI 评测之后，检查公开成绩中是否有原先通过、现在失败的题目。即使总通过率不变，也会指出具体题号并返回 1。没有这样的变化返回 0。若任务、输入、重复次数、模型标识、引擎版本不同，或存在无效样本，返回 2。它不把两次运行的私有测试结果混进公开成绩。

需要把成本或分维度回退也纳入门禁时，可以追加 `--max-token-increase 0.1`、`--max-latency-increase 0.2` 或 `--max-segment-drop 0.02`。三者默认关闭；启用后缺指标返回 2（无法验证，不能静默通过），超预算返回 1。报告会给出配对 sign test、95% bootstrap 区间和多重比较校正后的证据标签，2–4 题的差距不会被误报为显著。

提交结果前可用 `npm run provenance -- results/<runId>/results.json` 重算 suite 与 fixtures/prompts 摘要并核对 model、profile、envKeys，任何漂移返回 1。跨多轮回归用 `npm run trend -- results` 查看新回归、连续失败和恢复。

使用门禁前请在模型矩阵中给每行填写 `expectedProvider` 和 `expectedModel`。用 `npm run models:check -- models.json` 检查路由。某个服务入口的配置名称并不能证明其后端权重从未变化。

模型预检和断点续跑要求使用标准 `dsh` 命令。自定义题包的启动参数或环境变量可能让实际运行的模型偏离预检结果。请把补丁和环境变量配置在模型矩阵的 `patch` 和 `env` 中。新版按每行实际使用的 DSH 版本比较。旧记录若覆盖了 `DSH_BIN` 或 `PATH` 却没有记录该行的版本，门禁会拒绝对比。

## 4. 长任务中断后怎么办

[断点续跑说明](checkpoint.md)给出了分题保存、恢复和防止配置变化的命令。它需要在开跑前选用 `npm run checkpoint`。普通批量运行留下的半成品不能直接作为断点导入。每个完成的组合会有单独的 `results.json`，可以按上述方式独立复核。
