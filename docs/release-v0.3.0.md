# DSH Benchmark v0.3.0 / npm 发布与可安装 CLI

面向 DeepSeek Harness Agent 的开放、可复现 benchmark。v0.3.0 把 runner 发布成 npm 上的 CLI：`dsh-benchmark` 可以直接安装或通过 `npx` 运行，suite 和 fixtures 随包分发，不再要求用户先克隆仓库。

An open, reproducible benchmark for DeepSeek Harness agents. v0.3.0 ships the runner as an npm CLI: install `dsh-benchmark` globally or run it with `npx`; the suites and fixtures travel with the package.

- npm: <https://www.npmjs.com/package/dsh-benchmark>
- 安装：`npm install -g dsh-benchmark`，或直接 `npx dsh-benchmark`
- 版本：`0.3.0`（`latest`）

## 用法 / Usage

前置仍然是 `@deepseek-ai/dsh` 和 `dsh-regress`。在任意工作目录运行，`models.json` 和 `results/` 读写当前目录，suite 和 fixtures 默认使用包内的副本：

```sh
dsh-benchmark --dry-run
dsh-benchmark
dsh-benchmark --suite suite-hard.yml
dsh-benchmark --case retry-client,deep-merge --repeat 5 --timeout 90
```

`--suite` 先按当前目录解析，找不到再回退到包内；自定义 suite 的 `fixtures/` 相对 suite 文件解析。没有 `models.json` 时，runner 会以退出码 1 结束并提示复制包内 `models.example.json`（`--dry-run` 会直接使用示例矩阵并给出提示）。

## 包内容 / Package contents

- `run.mjs`：CLI 入口（`bin: dsh-benchmark`）
- `suite.yml`（8 个任务）、`suite-long.yml`（2 个）、`suite-hard.yml`（4 个），共 14 个任务、57 项确定性检查
- `fixtures/`：每个任务的初始工作区
- `models.example.json`、`docs/`、`scripts/`
- 发布 tarball：62 个文件、约 48 kB

`results/` 和 `.github/` 不进入 npm 包。

## 验证 / Verification

- `npm run validate`：三个 suite 的结构、`file_sha256` 和 14 个 fixture 的修复前失败全部通过。
- 从官方 registry 全新安装后，`dsh-benchmark --version` 输出 `0.3.0`，`dsh-benchmark --dry-run` 正确解析包内 suite 与示例矩阵。
- hard pack 4-task repeat-3（`20261201103038`）：ds 4/4、12/12 attempts（30m23s / 1,415,536 tokens）；nova 3/4，`portfolio-rebalance` 2/3（一次 600s 超时），`mock-brain-settings` 双方均 3/3。
- registry 上的 `sha512` integrity 与本地发布产物一致。

## 发布说明 / npm notes

本次首发由 npm 的 staged publishing 流程处理：registry 会保留一个 `0.0.0-stage` 占位版本，`latest` 指向正式的 `0.3.0`。占位版本属正常现象，不需要手动处理。

## 兼容性 / Compatibility

- Node.js >= 20
- 结果格式与 v0.2.x 相同；`suite` 字段现在相对运行目录记录，suite SHA 和 per-case 结果不变
- 仓库内仍可用 `node run.mjs`，与 `dsh-benchmark` 等价
