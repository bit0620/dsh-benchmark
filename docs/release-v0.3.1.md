# DSH Benchmark v0.3.1 / npm 发布：第 15 个任务 plugin-mcp-bridge

面向 DeepSeek Harness Agent 的开放、可复现 benchmark。v0.3.1 把 hard pack 扩展到 5 个任务：新增 `plugin-mcp-bridge`，用本地 stdio MCP-like server 验证插件的 MCP 客户端与工具注册。

An open, reproducible benchmark for DeepSeek Harness agents. v0.3.1 adds the 15th task, `plugin-mcp-bridge`: a deterministic local MCP-like server over stdio plus a plugin tool that mounts it.

- npm: <https://www.npmjs.com/package/dsh-benchmark>
- GitHub release: <https://github.com/bit0620/dsh-benchmark/releases/tag/v0.3.1>
- 安装：`npm install -g dsh-benchmark`，或直接 `npx dsh-benchmark`
- 版本：`0.3.1`（`latest`）

## 新任务 / New task

`plugin-mcp-bridge`（DSH plugin development / MCP）：

- fixture 自带一个逐行 JSON-RPC 2.0 的 mock MCP server（`initialize`、`tools/list`、`tools/call`、`notifications/initialized`）。
- 实现 `createMcpClient(options)`：spawn stdio server、完成 initialize 握手、返回 `{ listTools(), callTool(), close() }`；覆盖 JSON-RPC error、请求超时、子进程启动失败和幂等关闭。
- 实现 `apply(ctx, options)`：通过 mock `ctx.tools.register` 注册 `mcp_echo`，执行时经 bridge 调 `echo_text` 并始终关闭 client。
- 测试文件与 mock server 都固定 SHA-256；修复前的 stub fixture 必须失败。

## 包内容 / Package contents

- `run.mjs`：CLI 入口（`bin: dsh-benchmark`）
- `suite.yml`（8 个任务）、`suite-long.yml`（2 个）、`suite-hard.yml`（5 个），共 15 个任务、62 项确定性检查
- `fixtures/`：每个任务的初始工作区
- `models.example.json`、`docs/`、`scripts/`
- 发布 tarball：70 个文件、约 53.5 kB

## 验证 / Verification

- `npm run validate`：三个 suite 的结构、`file_sha256` 和 15 个 fixture 的修复前失败全部通过。
- `plugin-mcp-bridge` 参考实现：9/9 本地测试通过；未修改的 fixture 按预期失败。
- `suite-hard.yml` SHA-256：`01bcca648340b7388a1056a79f0a720ffae1c3709a52f952a46a5b0c665952ac`。
- 单 case smoke（`20261201174924`）：双 1/1，ds 3m55s / 271,969 tokens，nova 9m14s / 35,445 tokens，0 超时。
- 5-task hard pack 首次全量（`20261201180311`）：ds 5/5（11m43s / 1,332,316 tokens，0 超时）；nova 4/5（31m46s / 777,866 tokens，`plugin-mcp-bridge` 一次 600s 超时，超时后 workspace 的 9 项测试通过），strict gate fail。
- npm 官方源：`0.3.1` 已是 `latest`，tarball 70 files / 53.5 kB；`npx dsh-benchmark@0.3.1 --version` → `0.3.1`。

## 兼容性 / Compatibility

- Node.js >= 20
- 结果格式与 v0.3.0 相同；`suite` 字段现在相对运行目录记录，suite SHA 和 per-case 结果不变
- 仓库内仍可用 `node run.mjs`，与 `dsh-benchmark` 等价
