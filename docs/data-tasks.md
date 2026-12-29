# 数据处理与模型评测题集

[suite-data.yml](../suite-data.yml) 包含 15 道离线 JavaScript 修复题。题目给出故障实现和接口约定，输入使用确定性的合成数据。测试覆盖数据清洗、标注、训练样本构建和模型质量评估。每题只需改动 `src/index.js`，运行任务无需下载数据集或调用外部业务服务。

## 试跑

在源码仓库根目录执行以下命令。第一条核对结构、文件摘要、故障样本与参考解，第二条只检查模型配置和启动参数，第三条用本地配置的模型正式跑两道题，每题重复三次。

```sh
node scripts/validate-suite.mjs suite-data.yml --run --solutions
node run.mjs --suite suite-data.yml --dry-run
node run.mjs --suite suite-data.yml --models models.json --case data-intent-f1,data-retrieval-at-k --repeat 3
```

## 题目

| 任务 ID | 需要修复的行为 |
| --- | --- |
| `data-event-window` | 埋点去重，按最后一次保留的记录计算静默期，验证同一时刻的顺序及跨用户隔离。 |
| `data-asof-join` | 为请求匹配当时生效的配置，防止使用未来信息，区分同秒更新与过期记录。 |
| `data-sensor-gaps` | 按实际时间间隔插补监测缺失值，拒绝跨过过长的观测空档或外推。 |
| `data-adjudication` | 按标注者归并修订和撤票，以人数门槛和严格多数决定是否送审。 |
| `data-intent-f1` | 计算意图分类的宏、微 F1，明确拒答、未出现类别和未知标签的计分方式。 |
| `data-retrieval-at-k` | 在固定召回深度下计算命中率、MRR 和宏召回率，处理重复文档与空参考集合。 |
| `data-confidence-bins` | 按置信度分桶并计算按样本数加权的 ECE，区分概率 1、边界值和空桶。 |
| `data-pass-at-k` | 用无放回抽样计算代码生成 pass@k，防止组合数溢出和样本量不足被忽略。 |
| `data-split-leakage` | 用来源和文本指纹的传递关系识别跨训练集与评测集的数据泄漏。 |
| `data-annotation-csv` | 解析带引号、嵌入换行、转义和空字段的标注导出文件，拒绝格式错误。 |
| `data-utf8-spans` | 将跨语言标注的 UTF-8 字节区间转换为 JavaScript 索引，检测码点中间的无效边界。 |
| `data-latency-slo` | 分别报告成功请求延迟与全请求达标率，按模型计算最近秩分位数。 |
| `data-sft-mask` | 为多轮对话生成训练标签与注意力掩码，保留最后一轮的监督信号并区分真实零与填充。 |
| `data-field-audit` | 审计嵌套 JSON 的缺失、显式空值、类型错误与合法假值，处理带点键名和数组索引。 |
| `data-rouge-l` | 用最长公共子序列评价摘要，按样本比较多个参考答案，保留重复词的顺序约束。 |

## 判分与复核

每题有 3 项顶层检查，分别执行 `node --test test/index.test.js`、核对测试文件 SHA-256、核对 `package.json` SHA-256，共 45 项。每题的输入都内联在测试文件中。运行测试时没有网络或真实时间依赖。单题默认超时 240 秒。

题集中包含 62 项 Node 子测试。原始实现通过 15 项基础行为对照，另有 47 项失败，每个任务都至少触发一次业务断言。逐题在独立副本中用源码仓库的 `test/solutions/<任务 ID>.js` 替换 `src/index.js` 后，应通过全部 62 项子测试。参考实现与评测工作区分开存放。

正式比较模型时应使用相同的题集版本、任务子集、重复次数与超时设置。按任务报告所有重复都成功的比例，同时列出每次尝试的结果。题集内的 F1、ECE、pass@k 等指标是各自编程题的计算目标。整套成绩按代码修复任务通过率统计。
