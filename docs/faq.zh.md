# 常见问题

## 两个模型都通过同样的任务，这个 benchmark 还有意义吗？

有。当前是 starter pack，目标是让合格的 DSH Agent 能通过；即使都到 8/8，仍可用 **token、耗时和超时** 区分模型。8-task 干净跑里两个模型都通过，但 nova 少用 39% token，ds 快 4m43s；新增的插件工具任务 token 差距最大。更难的任务已落地，见 [long-suite.md](long-suite.md) 和 [hard-suite.md](hard-suite.md)；待做想法在 [task-ideas.md](task-ideas.md)。

## 为什么不同轮的 token 差这么多？

Agent 可能花很多 token 读文档、重试失败命令或探索文件；这是真实成本，所以直接报告。比较时必须用同一 `suiteSha256` 和同一 task 数。

## 为什么同一个任务这轮通过、下轮超时？

预算是一堵硬墙。单轮不是 flakiness 估计；需要 `--repeat 3`。超时可能发生在工作区里已经有合理实现、agent 还在验证时，所以它衡量的是“是否在预算内完成”，不只是代码对不对。超时单独计数，不要把一次超时直接说成模型能力差。

## 为什么一个模型更快但更贵？

时间和 token 是两回事：模型可以思考很久但 token 少，也可以动作很快但读大量上下文。排行榜先按通过率、再按 token 排序，同时单独报告耗时。

## 为什么不能跨轮比较行？

任务数和 `suiteSha256` 会随着 benchmark 增长而变化。只有 suite hash 和 task 数都相同的行才可直接比较。

## 为什么 `dsh-regress` 有时是 linked checkout？

开发时全局命令可能指向工作区。runner 会为每个模型记录版本，并在中途变化时写 `dshRegressChanged`。正式结果请用稳定安装，运行期间不要改 linked 工作树。