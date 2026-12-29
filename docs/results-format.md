# Results format / 结果格式

Each `results/<runId>/results.json` is a self-contained summary. Raw transcripts stay under `results/runs/` and are gitignored.

## Top level

| Field | Meaning |
| --- | --- |
| `benchmark`, `version` | Runner identity; `version` comes from `package.json`. |
| `runId` | Timestamp-based id; the directory name. |
| `environment.node`, `platform` | Node and OS used for the run. |
| `environment.dsh` | `dsh --version` output. |
| `environment.dshRegress` | `dsh-regress --version` output captured at run start. |
| `environment.dshRegressChanged` | Present and `true` when a model row saw a different dsh-regress version (for example, a linked working tree was edited mid-run). |
| `suite`, `suiteSha256` | Suite path and CRLF-normalized SHA-256, so a result can be tied to the task definition. |
| `repeat` | Attempts per case. |
| `caseIds` | Comma-separated ids when the run used `--case`, otherwise `null`. |
| `environment.suiteChangedDuringRun` | Present and `true` when the suite file changed between run start and finish; such a row is not a clean full-suite result. |
| `startedAt`, `finishedAt` | UTC timestamps. |
| `rows[]` | One entry per model. |
| `inputsSha256` | Digest of the selected fixture files and external prompts, with stable paths and case IDs. |
| `pairs[]` | Aligned strict case counts for each compatible pair and the signed fraction A minus B. |

## Row

| Field | Meaning |
| --- | --- |
| `model`, `profile` | Display name and DSH profile. |
| `ok`, `passed`, `total`, `passRate` | Gate result and case counts. |
| `tokens`, `cost`, `durationMs`, `timeouts` | Aggregate usage. `cost` is estimated from the suite pricing block. |
| `failedCases` | Case ids that failed (including flaky cases). |
| `flakyCases` | Case ids with mixed attempt outcomes, when `repeat` > 1. Older summaries may omit the field; the per-case `flaky` flags still carry the evidence. |
| `runId` | The dsh-regress run id for that model. |
| `report` | Relative path to the dsh-regress HTML report (raw tree, gitignored). |
| `cases[]` | Per-case `id`, `ok`, `skipped`, `flaky`, `passRate`, `durationMs`, `tokens`, `timeouts`, read from the dsh-regress results file. |
| `dshRegress` | Version captured immediately before that model started. |
| `envKeys` | Environment variable **names** set for the model, never values. |
| `pricing` | Effective estimation rates per million tokens. Local price assumptions may differ from billing. |
| `analysis` | Strict-case Wilson interval, pass counts for initial samples, unstable cases, nearest-rank p50 and p95 in milliseconds, and failure signals. Missing statistics are null. |
| `cases[].failures`, `cases[].failedChecks` | Primary failure counts and all failed check types. Multiple checks can fail on one attempt. |
| `cases[].samples`, `passedSamples`, `sampleMs`, `retries` | Initial sample counts, successful samples, recorded durations, and separate retry count. |

## Notes

- A non-zero headless exit is recorded but does not fail a case whose checks pass; suites that need the exit code set `requireExitZero: true`.
- A timeout is a failed attempt; checks do not run.
- Different task counts and suite hashes are not directly comparable. Check `suiteSha256` before comparing rows.
- Older summaries may omit `caseIds`, row-level `dshRegress`, `environment.suiteChangedDuringRun`, and row-level `flakyCases`; the fields were added as the runner grew. The top-level `environment.dshRegress` is the fallback when a row-level value is absent.
- `npm run compare -- a/results.json b/results.json` refuses mixed suite hashes, then reports gate, case, timeout and flaky changes. When an older row has no `flakyCases`, it derives flaky ids from the per-case `flaky` flags.
