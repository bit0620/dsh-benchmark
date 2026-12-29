# 断点续跑

在源码仓库根目录用 Node.js 运行。首次执行选择一个全新的目录，例如 Git 已忽略的 `results/runs/pilot`。用自己的 `models.json`，不要把模型配置、状态目录、补丁或原始对话传到公共仓库。

## 先估算，再运行

```sh
node scripts/checkpoint.mjs --models models.matrix.example.json --dir results/runs/pilot --repeat 3 --dry-run
node scripts/checkpoint.mjs --models models.json --dir results/runs/pilot --case bug-inbox-schema,bug-ray-batcher --repeat 2
node scripts/checkpoint.mjs --models models.json --dir results/runs/pilot --case bug-inbox-schema,bug-ray-batcher --repeat 2 --resume
```

第一行只读取题库与矩阵，不执行 DSH 或评测引擎，也不建目录。默认选择六个题包的全部 50 题。示例矩阵的三组配置每题各做三次，计划执行 450 次。后两行会实际使用本机 DSH，可能消耗模型额度。省略 `--repeat` 时每题一次。也可以用 `--suite suite-bugs.yml` 等参数只选一个题包。

每道题按矩阵顺序依次测完各组模型，再转入下一道题。一次调度只执行一个模型的一道题，包含该题全部重复次数。没有服务异常时，答错、断言失败或题内超时均会保留为评测结果。重启时会跳过已完整作答的题目，包括答错的题目。

服务错误、鉴权失败、限流、执行器异常或样本不完整会停止后续调度。解决问题后使用完全相同的命令追加 `--resume`。不完整的模型与题目组合从头补跑，原始记录会保留，部分已执行的重复样本可能再次消耗额度。不会把前一轮部分作答和新一轮拼为一份成绩。一次 CLI 返回 0 表示调度完整，可能仍有答错的题。返回 2 表示配置异常或调度未完成。收到中断信号后返回 130。

## 如何看结果

| 路径 | 用途 |
|---|---|
| `plan.json` | 首次启动的题库、输入、模型矩阵与补丁摘要，以及 Node、引擎版本和模型标识 |
| `summary.md` | 各题和模型的最新状态与结果链接 |
| `summary.json` | 每次调度的状态、结果相对路径和摘要。统计单位为模型与题目组合 |
| `jobs/000001-1/results.json` | 第一个组合的第一轮原始 benchmark 汇总 |
| `jobs/000001-1/runs/` | dsh-regress 的原始评测证据 |
| `jobs/000001-1/receipt.json` | 原始结果文件的校验值和本次判定 |

中途退出后，汇总表可能只显示上一个完成的组合。续跑会核对各次结果和原始记录，再重建汇总。每次补跑使用新目录，保留之前的错误记录。由于每题单独启动引擎，耗时和模型请求数应按各次实际记录核算。

## 避免混入不同实验

- `--resume` 核对题包、所选输入、重复次数、矩阵文件和补丁文件。修改模型或补丁、切换评测引擎、修改输入或修改已保存的成绩都会中止续跑，请另选新目录。
- 真实运行要求能通过 DSH 的 `--dump-config` 获取明确的 provider 和 model。使用标准 `dsh` 命令，按矩阵指定 profile 与 patch。配置只标识所选服务，不证明服务背后的权重一致。建议先通过 `node scripts/check-models.mjs models.json` 检查重复路由。
- 试算 `--dry-run --resume` 只核对静态输入，计划次数覆盖整个实验。实际续跑还要核验引擎、模型和原始结果。
- 同一目录同一时间只允许一个调度器。请使用本机磁盘。续跑只有在同一台机器确认旧进程已退出时才会回收遗留锁。状态目录仅供自己使用，不能从未知来源导入。
