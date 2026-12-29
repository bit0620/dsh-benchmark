# 贡献指南 / Contributing

感谢你愿意贡献任务或结果。这个仓库只接受**可复现**的内容：一个检查必须能在普通笔记本上重复得到同样的结论。

Thanks for contributing. This repository only accepts **reproducible** artifacts: a check must reach the same verdict on an ordinary laptop.

## 开发环境 / Setup

```sh
git clone https://github.com/Bit0620/dsh-benchmark.git
cd dsh-benchmark
npm ci
npm run validate
```

`npm run validate` 会：

1. 校验 [六个题包](docs/benchmark-v0.5.md) 的结构、跨包 ID 唯一性和每个 `file_sha256`；
2. 把每个 fixture 复制到 `.tmp-validate/`；
3. 跑 `node --test`，要求**未修复**的 fixture 失败；
4. 拒绝永远无法通过的 `file_contains` / `file_not_contains`（被固定的文件本身已含/不含该文本）。

如果修改了 fixture，同步更新对应 `file_sha256`，否则 CI 会失败。文档改动后跑 `npm run check-links`，CI 也会检查相对链接。

`npm run validate` checks the six packs, pins, and cross-pack IDs. The 48 fixtures with Node tests must fail before a fix. For 35 new cases the initial failure must include an assertion failure and all tests must pass after installing the reference fix. Use `npm run verify:controls` with dsh-regress for all 50 cases. Keep the reference files outside the fixtures and package. Update pins whenever a fixture changes. Run `npm run check-links` to verify relative links.

## 添加任务 / Add a task

1. 在 `fixtures/<task-id>/` 放一个自包含的小 fixture。
2. 在 `suite.yml` 添加一个 case：`task` 写真实用户口吻，`checks` 优先用 `command`、`json`、`file_*`。长任务放 `suite-long.yml`，严格契约任务放 `suite-hard.yml`，避免改变 starter 排行榜口径。
3. 用 `file_sha256` 固定测试和输入文件，防止 Agent 改测试通过。
4. 本地跑 `npm run validate`；再跑一次真实 DSH（可选但推荐）。
5. 提 PR 时说明：预期的失败模式、哪个检查抓住它、你跑过什么。

不要在任务里放密钥、个人路径、公司内部数据或需要联网的服务。

1. Add a self-contained fixture under `fixtures/<task-id>/`.
2. Add a case to `suite.yml`; write the prompt as a real user would, and prefer `command`, `json`, and `file_*` checks. Long tasks go in `suite-long.yml`; stricter contract tasks go in `suite-hard.yml`, so the starter leaderboard stays comparable.
3. Pin test and input files with `file_sha256` so an agent cannot pass by rewriting them.
4. Run `npm run validate`; a real DSH run is recommended but optional.
5. In the PR, state the expected failure mode, the check that catches it, and what you ran.

Do not include secrets, personal paths, internal data, or network-dependent services in a task.

## 提交结果 / Submit a result

结果 PR 只添加：

- `results/<runId>/results.json`
- `results/<runId>/leaderboard.md`
- `LEADERBOARD.md` 里的一行

并说明 DSH 版本、model/provider、profile 设置、OS/Node、是否使用 `repeat`。不要修改别人的数字，不要提交无法复现的运行。字段说明见 [docs/results-format.md](docs/results-format.md)。

Result PRs add only those files and one line in `LEADERBOARD.md`, with the DSH version, model/provider, profile settings, OS/Node, and whether `repeat` was used. Do not edit other rows or submit a run you cannot reproduce.

## PR 规则 / PR rules

- 一个 PR 只做一件事。
- 不提交 `models.json`、`results/runs/`、`.tmp-validate/`。
- 不改无关格式或重排文档。
- CI 必须通过：`npm ci`、结构/hash 校验、fixture 失败校验、dry-run。
- 安全或权限相关改动请先开 issue 说明威胁模型。

- One concern per PR.
- Never commit `models.json`, `results/runs/`, or `.tmp-validate/`.
- Do not reformat unrelated files.
- CI must pass: `npm ci`, structure/hash validation, fixture-failure validation, dry-run.
- For security or permission changes, open an issue with the threat model first.

## License

提交即表示你同意以 MIT 许可证发布你的贡献。
By contributing, you agree that your contribution is licensed under MIT.
