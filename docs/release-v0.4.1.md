# DSH Benchmark v0.4.1 / 支持 DSH 0.3.0-rc.3+

v0.4.1 让 dsh-benchmark 可以在 DSH 0.3.0-rc.3 及之后的 0.3.x 预发布版上安装使用：`engines.dsh` 现在同时接受 0.2.x 与 0.3.0-rc.3+（< 0.4.0），README 的安装要求也同步写明。benchmark 任务、检查与 runner 行为均未变化。

v0.4.1 lets dsh-benchmark install on DSH 0.3.0-rc.3+ (< 0.4.0) as well as 0.2.x. Benchmark tasks, checks, and runner behavior are unchanged.

- GitHub: <https://github.com/bit0620/dsh-benchmark>
- npm: <https://www.npmjs.com/package/dsh-benchmark>
- 版本：`0.4.1`
- 安装：`npm install -g dsh-benchmark` 或 `npx dsh-benchmark`

## 变化 / Changes

- `engines.dsh`：`>=0.2.0 <0.3.0 || >=0.3.0-rc.3 <0.4.0`（原先只允许 0.2.x）。
- README 中英文的安装要求写明支持的 DSH 版本，并补上 DSH 版本徽章。

## 验证 / Verification

- `npm test`：7/7 通过。
- `npm run validate`：三个 suite、15 个 fixture 的修复前失败全部通过。
- `npm run check-links`：23 个 Markdown 文件，相对链接全部可解析。
- `node run.mjs --version` → `0.4.1`。
- `npm pack --dry-run`：包内含 README、docs 与插件入口。

## 兼容性 / Compatibility

- 要求 DSH `>=0.2.0 <0.3.0 || >=0.3.0-rc.3 <0.4.0`，Node.js `>=20`。
- benchmark 内容与 0.4.0 相同：15 个任务、62 项确定性检查。
