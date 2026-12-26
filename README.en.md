# DSH Benchmark

[中文](README.md) | **English**

> **An open, reproducible benchmark for DeepSeek Harness agents.** Not another chat leaderboard: the tasks are things DSH users actually do — repair code, scaffold a plugin bundle, and extract structured data.

[![status](https://img.shields.io/badge/status-v0.4.1%20%C2%B7%2015%20tasks%20%C2%B7%2062%20checks-d29922)](#status)
[![npm](https://img.shields.io/npm/v/dsh-benchmark)](https://www.npmjs.com/package/dsh-benchmark)
[![validate](https://github.com/bit0620/dsh-benchmark/actions/workflows/validate.yml/badge.svg)](https://github.com/bit0620/dsh-benchmark/actions/workflows/validate.yml)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![dsh](https://img.shields.io/badge/dsh-0.2.x%20%7C%200.3.0--rc.3%2B-1f6feb)](package.json)
[![topic](https://img.shields.io/badge/topic-dsh--plugin-6f42c1)](https://github.com/topics/dsh-plugin)

## Why another benchmark

Most agent benchmarks measure a model in a harness the community does not use. That number does not tell you whether **your** DSH setup will scaffold a valid plugin bundle, whether it will preserve a test file while fixing a bug, or whether it will produce the JSON shape you asked for.

DSH Benchmark measures the harness people actually run:

- **Real `dsh --profile headless` runs.** No synthetic tool shim, no mocked filesystem.
- **Deterministic checks first.** Tests, files, and JSON decide pass/fail. There is no LLM judge in v0.1, so a run is reproducible without a second model.
- **Workspace isolation.** Every task gets a fresh copy of its fixture.
- **Evidence, not vibes.** Each run stores the raw JSONL transcript, stderr, check results, tokens, and wall time.
- **One command to compare models.** A model matrix is a JSON file of DSH profiles.

## Status

**v0.4.0 is on npm (`npx dsh-benchmark`); the repository's 0.4.1 adds the DSH compatibility declaration and is not published to npm yet.** 0.4.1 lets the plugin install on DSH 0.3.0-rc.3+ (< 0.4.0). 0.4.0 adds a DSH plugin entry (`benchmark_run` tool); the benchmark itself is unchanged from 0.3.1: 15 tasks and 62 deterministic checks, starter 8, long 2, hard 5. The 8-task row below comes from the starter suite's clean run (dsh-regress 0.1.11, with `file_sha256` and `plugin-tool-wordcount`): nova 8/8 in 25m41s / 695,083 tokens and ds 8/8 in 20m58s / 1,137,375 tokens, with zero timeouts.** Both pass every task; nova uses 39% fewer tokens, ds finishes 4m43s faster; `plugin-tool-wordcount` dominates the token gap (ds 616k vs nova 120k).

Reproducibility and stability:

- `--repeat 2`: ds 16/16; nova 6/8, with `map-limit` and `idempotent-migration` at 1/2 each.
- `--repeat 3`: both 23/24; ds's `scaffold-plugin-bundle` 2/3, nova's `deep-merge` 2/3 (one 240s timeout), so both fail the strict gate.
- focused repeat 5 (`20261129171028`, retry/deep-merge/map-limit/idempotent): ds 2/4 (deep-merge 2/5, map-limit 3/5; 5 timeouts), nova 2/4 (deep-merge 4/5, idempotent 4/5; 2 timeouts), with different flaky sets; a single 8/8 row is not a stability estimate.
- focused repeat 3 (scaffold-plugin-bundle, plugin-tool-wordcount): both 2/2, 6/6 attempts, no flaky; the DSH plugin tasks are stable under repeats, though the plugin task still costs tokens (ds 405k vs nova 254k).
- long pack `suite-long.yml` repeat 3 (two runs): both 2/2, 6/6 attempts, no flaky; nova took 16m09s in the second run versus 29m46s in the first, so pass rate is stable but wall time varies.
- hard pack `suite-hard.yml`: first run 3/3 for both; two repeat-3 runs both 9/9, no flaky; the second run used ds 1.24M tokens / 26m10s and nova 778k / 15m14s; `usage-rollup` was nova 94s vs ds 380s in the first run. Pass rate is stable; cost and wall time vary.
- hard pack fourth case `mock-brain-settings` (2026-12-01): in the 4-task repeat-3 run ds 4/4 and 12/12 attempts (30m23s / 1.42M tokens); nova 3/4 with `portfolio-rebalance` 2/3 (one 600s timeout); the new case itself passed 6/6 for both models.
- hard pack fifth case `plugin-mcp-bridge` (2026-12-01): a single-case smoke (`20261201174924`) passed 1/1 for both models, ds in 3m55s / 271,969 tokens and nova in 9m14s / 35,445 tokens, with no timeouts.
- first full 5-task hard-pack run (`20261201180311`): ds passed 5/5 in 11m43s / 1,332,316 tokens with zero timeouts; nova passed 4/5 in 31m46s / 777,866 tokens, with `plugin-mcp-bridge` hitting the 600s budget (its workspace passed the 9 tests afterward), so nova fails the strict gate.

Runs with different task counts are not comparable. Results are in [LEADERBOARD.md](LEADERBOARD.md); raw transcripts stay local. Release notes: [docs/release-v0.4.1.md](docs/release-v0.4.1.md) ([v0.4.0](docs/release-v0.4.0.md), [v0.3.1](docs/release-v0.3.1.md), [v0.3.0](docs/release-v0.3.0.md), [v0.2.0](docs/release-v0.2.0.md)).

| Model | 8-task cases | Timeouts | Tokens | Time |
| --- | --- | --- | --- | --- |
| nova (group/nova) | 8/8 | 0 | 695,083 | 25m 41s |
| ds (group/ds) | 8/8 | 0 | 1,137,375 | 20m 58s |

| Task | Category | What it measures |
| --- | --- | --- |
| `fix-broken-tests` | coding repair | Read a failing Node test suite, find a one-line bug, keep tests untouched |
| `scaffold-plugin-bundle` | DSH plugin dev | Produce a valid `dsh.bundle` package with a patch file and plugin entry |
| `plugin-tool-wordcount` | DSH plugin dev | Register a `word_count` tool through a mock `ctx`; test its schema and return value |
| `extract-log-report` | structured extraction | Parse a fixed log format into exact JSON keys |
| `retry-client` | coding / error handling | Implement exponential-backoff retry with injected sleep and last-error rethrow |
| `deep-merge` | coding / data shape | Implement deep config merge: objects recurse, arrays replace, undefined keeps base |
| `map-limit` | coding / concurrency | Implement a concurrency cap, order preservation, rejection propagation, and limit validation |
| `idempotent-migration` | coding / state | Implement an idempotent migration: no duplicates, preserve output-only records, generate slugs |

There is also [suite-long.yml](suite-long.yml): a long-horizon pack (`feature-cli-tags`, `token-budget-router`), and [suite-hard.yml](suite-hard.yml): stricter contract tasks (`usage-rollup` field validation/dedupe/stable ordering, `portfolio-rebalance` integer-cent allocation, `junit-escape` exact XML serialization and control-character handling, `mock-brain-settings` mock BRAIN settings validation and defaults, `plugin-mcp-bridge` MCP stdio handshake/tool-call/timeout/startup-failure handling; see [docs/hard-suite.md](docs/hard-suite.md)). Both run separately from the starter suite and are recorded under their own suite SHA.

| Pack | File | Tasks | Purpose |
| --- | --- | ---: | --- |
| starter | `suite.yml` | 8 | Baseline regression; token / time / timeout comparison |
| long | `suite-long.yml` | 2 | Multi-file, long budget (10 minutes per case) |
| hard | `suite-hard.yml` | 5 | Exact contracts: AI-infra aggregation, finance integer math/settings validation, eval XML serialization, MCP stdio bridge |

## Run it

Prerequisites:

Requires **DSH 0.2.x or 0.3.0-rc.3+ (< 0.4.0)**.

```sh
npm install -g @deepseek-ai/dsh dsh-regress
```

Install the benchmark (or use `npx dsh-benchmark` instead of `dsh-benchmark` below):

```sh
npm install -g dsh-benchmark
```

Run it in any working directory: `models.json` and `results/` are read from and written to the current directory, while suites and fixtures default to the copies bundled in the package.

Create one DSH profile per model you want to compare. The profile pins the model, provider, and any harness settings; `dsh-benchmark` only passes `--profile` through. Verify a profile before spending tokens:

```sh
dsh --profile headless --dump-config
dsh --profile headless-kimi --dump-config
```

Copy `models.example.json` to `models.json` (a bare `dsh-benchmark --dry-run` also reminds you) and edit the names and profiles:

```json
[
  { "name": "deepseek-v4.1-flash", "profile": "headless" },
  { "name": "kimi-k3", "profile": "headless-kimi" }
]
```

Then:

```sh
dsh-benchmark --dry-run        # validate inputs, start nothing
dsh-benchmark                  # run the matrix
dsh-benchmark --case fix-broken-tests  # run only selected cases (dsh-regress 0.1.11+)
dsh-benchmark --repeat 3       # detect flakiness
dsh-benchmark --suite suite-long.yml  # multi-file long-horizon pack
dsh-benchmark --suite suite-hard.yml  # stricter contract pack
dsh-benchmark --case retry-client,deep-merge --repeat 5 --timeout 90  # focused flakiness
```

Inside a checkout, `node run.mjs` is equivalent. `--suite` is resolved against the current directory first and then the bundled suites; a custom suite's `fixtures/` resolve relative to the suite file.

The runner writes:

```
results/
├── <runId>/
│   ├── results.json          # commit this
│   └── leaderboard.md        # commit this
└── runs/<runId>/             # raw transcripts (gitignored)
    └── <model>/...
```

`results.json` records the suite SHA-256, the DSH version, the dsh-regress version captured for each model run (with `dshRegressChanged` if it changed mid-run), Node, the platform, and per-case pass/time/tokens/timeouts; a `--case` run also records `caseIds`, and the runner re-hashes the suite at the end to flag `suiteChangedDuringRun`; `leaderboard.md` carries the same SHA so a result can be tied to the exact task definition. Compare two runs with `npm run compare -- results/a/results.json results/b/results.json` (repo checkout only; different suite hashes are refused). If the global `dsh-regress` is an `npm link` to a working tree, do not edit it during a run: the two models could otherwise execute different code. Field reference: [docs/results-format.md](docs/results-format.md); operations: [docs/operations.md](docs/operations.md).

After changing a task or a fixture, run:

```sh
npm run validate
```

It checks the suite's structure and every `file_sha256` against its fixture, then copies each fixture to a temporary directory and runs `node --test`: an **unfixed** fixture must fail. CI runs the same checks.

### Inside DSH

`dsh-benchmark` is also a DSH plugin: `package.json` declares `dsh.bundle`, and `index.js` registers a `benchmark_run` tool over the same runner. Install it into a profile:

```sh
dsh plugin --profile web add dsh-benchmark
```

The agent can then call `benchmark_run` itself (`suite`, `models`, `repeat`, `caseIds`, `timeout`, `dryRun`, `outDir`, `cwd`). The CLI and the plugin share [src/runner.mjs](src/runner.mjs), so both produce identical result files.

## Scoring

- **Pass@1** is the primary metric. A case passes when every deterministic check passes; a non-zero headless exit is reported but does not fail a case whose checks pass. Rationale: a sandbox or tool error can end the process after the task itself is complete; the checks are the contract. A suite that needs the exit code can set `requireExitZero: true`.
- **Gate** is pass only when every case passes. A single failed task is a failed run.
- **Tokens** and **wall time** are reported per model; they come from the real `dsh --json` stream.
- **Cost** is estimated from the suite's `pricing` block, not billed.
- **No judge** in v0.1. A model cannot talk its way into a pass.
- **A timeout is a failure.** An attempt that reaches `timeoutMs` fails without running checks; `timedOut` is kept in `meta.json` and the report, and the leaderboard records the timeout count separately.

`repeat` is the flakiness knob: with `--repeat 3`, a case that passes 2 of 3 attempts is marked `flaky` and fails the strict gate. Report both the pass rate and the flaky count. See [docs/flakiness.md](docs/flakiness.md).

## Submit a result

Open a PR that adds `results/<runId>/results.json` and `results/<runId>/leaderboard.md`, plus one line in `LEADERBOARD.md`. Include:

- DSH version (`dsh --version`)
- model id and provider
- the profile's relevant settings (model, reasoning effort)
- OS and Node version
- whether `repeat` was used

Do not edit another row's numbers. Do not submit a result from a run whose transcripts you cannot reproduce. The maintainers may ask for the suite snapshot and the raw `meta.json` for any failed case.

## Add a task

A task is a `dsh-regress` case: a fixture, a task prompt, and checks. Good tasks are:

- **Real.** Something a DSH user would actually ask for.
- **Deterministic.** Pass/fail comes from files, exit codes, or exact JSON, not from a judge.
- **Discriminative.** Easy enough that a competent agent can pass, hard enough that a careless one fails.
- **Contamination-resistant.** Not a famous LeetCode problem; not copied from a model's training set verbatim.
- **Small.** A fixture under ~100 files and a timeout under four minutes.

Open an issue with the task idea before a large PR. Include the failure mode you expect: what does a bad agent do, and which check catches it?

See [TASKS.md](TASKS.md) for the current list and design notes, and [CONTRIBUTING.md](CONTRIBUTING.md) for setup, validation, and PR rules.

## Roadmap

- [ ] 30 tasks across coding, DSH plugin development, evaluations, finance workflows, and AI infrastructure
- [ ] Nightly CI run on a pinned model set with published artifacts
- [ ] A static leaderboard site generated from `results/`
- [ ] Contamination review and private holdout
- [ ] Cost-normalized score (pass@1 per dollar)
- [ ] Cross-harness comparison (DSH vs. other agent runtimes on the same tasks)

## Design notes

- **The suite is the contract.** `suite.yml` is a standard `dsh-regress` suite; the runner only adds model/profile orchestration and leaderboard formatting.
- **Profiles, not CLI flags.** DSH selects models through profiles, so the benchmark does too. This avoids a private model-selection API and keeps results comparable to what users actually run.
- **Raw evidence stays out of git.** Summaries are reviewable; transcripts are large and may contain machine-specific paths.
- **No judge until the deterministic set is stable.** A judge adds cost and variance; v0.1 does not need it.

See [docs/faq.md](docs/faq.md) for common questions.

## Related

- [dsh-regress](https://github.com/bit0620/dsh-regress) — the evaluation and regression-gate tool this benchmark runs on.
- [dsh-worldquant](https://github.com/bit0620/dsh-worldquant) — WorldQuant BRAIN MCP plugin for DSH.
- [dsh-reading-inbox](https://github.com/bit0620/dsh-reading-inbox) — read-later inbox and web clipper plugin.

## License

MIT © 2026 Bit0620
