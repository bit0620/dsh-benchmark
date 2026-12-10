# DSH Benchmark v0.4.0 / npm 发布：DSH 插件入口

面向 DeepSeek Harness Agent 的开放、可复现 benchmark。0.4.0 把同一个 runner 包成 DSH 插件：`dsh plugin add dsh-benchmark` 之后，Agent 可以自己调用 `benchmark_run`，不必先装全局 CLI。

An open, reproducible benchmark for DeepSeek Harness agents. 0.4.0 packages the same runner as a DSH plugin: after `dsh plugin add dsh-benchmark`, the agent can call `benchmark_run` itself instead of relying on a global CLI.

- npm: <https://www.npmjs.com/package/dsh-benchmark>
- GitHub release: <https://github.com/bit0620/dsh-benchmark/releases/tag/v0.4.0>
- 安装：`npm install -g dsh-benchmark`、`npx dsh-benchmark`，或 `dsh plugin --profile web add dsh-benchmark`
- 版本：`0.4.0`（`latest`）

## 变更 / Changes

- `package.json` 声明 `dsh.bundle`（`./cordis.patch.yml`），新增 `main` / `exports`。
- 新增 `index.js`：注册 `benchmark_run` 工具，参数 `cwd`、`suite`、`models`、`repeat`、`caseIds`、`timeout`、`dryRun`、`outDir`；返回每个模型的通过数、token、超时、失败/不稳定 case 和报告路径。
- 跑批逻辑从 `run.mjs` 抽到 `src/runner.mjs`，CLI 与插件共用；`run.mjs` 只保留参数解析和输出。
- 新增 `test/plugin.test.js`：注册形状、dry-run、参数校验。

**任务内容与 0.3.1 完全一致**：15 个任务、62 项确定性检查（starter 8、long 2、hard 5），`suite-hard.yml` SHA-256 仍为 `01bcca648340b7388a1056a79f0a720ffae1c3709a52f952a46a5b0c665952ac`。

## 包内容 / Package contents

- `run.mjs`：CLI 入口（`bin: dsh-benchmark`）
- `index.js` + `cordis.patch.yml`：DSH 插件入口
- `src/runner.mjs`：共用 runner（`exports["./runner"]`）
- `suite.yml`（8）、`suite-long.yml`（2）、`suite-hard.yml`（5），共 15 个任务、62 项检查
- `fixtures/`、`models.example.json`、`docs/`、`scripts/`

## 验证 / Verification

- `npm test`：3/3 通过（`test/plugin.test.js`）。
- `npm run validate`：三个 suite 的结构、`file_sha256` 和 15 个 fixture 的修复前失败全部通过。
- `npm run check-links`：21 个 Markdown 文件，相对链接全部可解析。
- `node run.mjs --version` → `0.4.0`；`node run.mjs --dry-run` 输出 suite SHA 与模型矩阵。
- CI `validate.yml` 的 package smoke 仍走 `npm pack` + `npx --package ./tgz dsh-benchmark --version`。

## 兼容性 / Compatibility

- Node.js >= 20
- 运行时依赖不变：`cross-spawn`；仍以 `dsh-regress` 作为执行层（`DSH_REGRESS_BIN` 可覆盖）
- 插件只在 `apply(ctx)` 里注册工具，不 import DSH 运行时，因此从 git 直接安装无需构建
