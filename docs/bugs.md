# GitHub 历史缺陷复现题

[suite-bugs.yml](../suite-bugs.yml) 包含 5 道独立编写的 Node.js 修复题。每道题保留一段可观察的故障行为，并将依赖、输入和测试缩减到可离线运行的范围。4 道题来自 Ray 和 Opik，1 道来自同一作者的阅读插件。

每题有 3 项门禁检查。它们分别执行固定测试文件、核对测试文件摘要、核对 `package.json` 摘要。共 15 项门禁检查，测试文件内部另有 26 个 `node:test` 用例。这些计数代表不同层次。原始项目源码、历史运行记录、模型输出和参考解都不会复制进 Agent 的工作目录。

## 来源与任务范围

### 1. bug-ray-batcher

[Ray Data #68636](https://github.com/ray-project/ray/issues/68636) · [PR #68752](https://github.com/ray-project/ray/pull/68752) · [合并提交 ef9ab6b](https://github.com/ray-project/ray/commit/ef9ab6b14c5db47676471f0693bfed46b2b22fd4) · [题目](../fixtures/bug-ray-batcher/src/index.js)

原问题涉及 `Batcher` 和 `ShufflingBatcher` 接受非正批量大小，可能导致空批次和数据丢失。题目用内存数组模拟切分，要求两条构造路径都在消费输入前报错，并保留普通模式的空值语义和乱序模式的缓冲区规则。安全整数、JavaScript 异常类型和消息属于本题约定。未实现 Ray 集群、Arrow 数据块和随机重排。

### 2. bug-opik-objective

[Opik #9874](https://github.com/comet-ml/opik/issues/9874) · [PR #9875](https://github.com/comet-ml/opik/pull/9875) · [合并提交 c5fbf6a](https://github.com/comet-ml/opik/commit/c5fbf6a0c80a249f20c8cfe86a0f71342ca98d00) · [题目](../fixtures/bug-opik-objective/src/index.js)

原问题涉及 pass@k 候选选择。当评测函数同时给出目标分数和诊断分数时，直接取列表最大值可能选错答案。题目覆盖同步选择和异步评测两条路径，包含缺失目标、负值、平局、匿名行和评测失败。以回调代替 SDK 和 GEPA 优化器，使用简化的分数对象。重复指标名取第一项是本题的明确约定。

### 3. bug-opik-verdict

[Opik #9578](https://github.com/comet-ml/opik/issues/9578) · [PR #9586](https://github.com/comet-ml/opik/pull/9586) · [合并提交 73720b6](https://github.com/comet-ml/opik/commit/73720b65bd5fd536e8f7540921b60c0a345d82b0) · [题目](../fixtures/bug-opik-verdict/src/index.js)

原问题涉及对话评测时无法识别带 Markdown 或引号的 yes/no，并把无法读取的回复计为肯定。题目直接输入一组模拟文本，检查开头的判词、词界、分母、全部无法识别时的异常，以及最多 20 个忽略位置。这里严格要求下划线成对，诊断通过返回值交付。既不发起对话，也不使用模型裁判给修复结果打分。

### 4. bug-opik-stream

[Opik #9889](https://github.com/comet-ml/opik/issues/9889) · [PR #9890](https://github.com/comet-ml/opik/pull/9890) · [合并提交 307359b](https://github.com/comet-ml/opik/commit/307359b5c303245cd21dd98977eeef9141684591) · [题目](../fixtures/bug-opik-stream/src/index.js)

原问题涉及 Azure OpenAI 流首块只有注释，导致记录的模型名、请求 ID 和创建时间为空。题目用对象数组模拟分块，要求分别选取每个字段的首个有效值，同时保留文本和末次累计用量。仅处理第一条候选文本，空白字符串与非法时间戳的判断按题目约定。未连接 Azure 服务或完整 SDK。

### 5. bug-inbox-schema

[dsh-reading-inbox 修复前 8d4e8b8](https://github.com/bit0620/dsh-reading-inbox/commit/8d4e8b8a950c0eb7cfa5d67ffa994f5558c0006b) · [修复提交 d81cb9f](https://github.com/bit0620/dsh-reading-inbox/commit/d81cb9f4dbd948864eaf1ae1891763ef7be189f9) · [题目](../fixtures/bug-inbox-schema/src/index.js)

原问题涉及 `reading_import`、`reading_stats`、`reading_feeds` 的实际返回字段与声明不一致。题目保留新增导入计数、按天统计数组和嵌套订阅字段。测试使用固定的历史式返回样本和一个只支持本题字段类型的校验函数，不读真实备份，也不启动宿主。只修复声明即可验证兼容性。

## 运行和解释

在项目根目录运行以下命令。第一条只核验套件及摘要，第二条额外检查未修复的题目确实能触发测试失败。

```sh
node scripts/validate-suite.mjs suite-bugs.yml
node scripts/validate-suite.mjs suite-bugs.yml --run
node run.mjs --suite suite-bugs.yml --dry-run
```

配置好自己的模型矩阵和 DSH 后，可先单独评测一题。

```sh
node run.mjs --suite suite-bugs.yml --case bug-opik-objective --repeat 3
```

源码检出中的参考解位于 `test/solutions/<id>.js`。验证时复制对应 fixture 到独立目录，将参考解覆盖副本中的 `src/index.js`，在副本内执行 `node --test`。保留仓库中的原始失败样本。参考解通过只能说明每道题有可行解。真实 Agent 的得分需要另行实测。

这组题有明确来源，适合检查特定行为的修复能力。题目公开且测试可见，模型可能见过上游补丁。结果只反映这些小型复现题的表现，不能据此认定模型已解决上游仓库的完整工程问题，或第三方项目采用了本工具。
