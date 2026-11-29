---
name: 任务提案 / Task proposal
about: 提议一个新的确定性 benchmark 任务 / Propose a deterministic benchmark task
title: "[task] "
labels: task
---

## 任务 / Task

用户会怎样提出这个请求？请写真实口吻的 prompt，不要写成考题。

How would a DSH user ask for this? Use the real request, not exam wording.

## Fixture

需要哪些文件？能否控制在约 100 个文件以内？是否需要网络？（尽量不要。）

Which files are needed? Keep it under ~100 files. Does it need network? (Prefer no.)

## 失败模式 / Failure mode

一个粗心的 Agent 会怎样做错？哪个检查能抓住它？

What does a careless agent do wrong, and which check catches it?

## 检查 / Checks

列出确定性检查：`command`、`json`、`file_contains`、`file_sha256`……

List the deterministic checks. A judge is optional and does not decide the gate.

## 作者验证 / Author verification

- [ ] 未修复的 fixture 会失败（`npm run validate`）
- [ ] 参考实现能通过
- [ ] 单个任务在普通笔记本上 4 分钟内完成
- [ ] 不是逐字抄来的公开题目；如有改编，附来源

- [ ] The unfixed fixture fails (`npm run validate`)
- [ ] A reference solution passes
- [ ] The task finishes under four minutes on a normal laptop
- [ ] Not copied verbatim from a public benchmark; if adapted, link the source