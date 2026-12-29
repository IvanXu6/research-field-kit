---
name: probe-choice
description: Choose a next question, observation or measurement for a small finite diagnosis table when several outcomes may be acceptable. Use for operational triage, bounded readings, form or export debugging and explaining why two observations cannot resolve a decision.
---

# 先决定问哪一项

1. 先列出需要作的决定，核实每种可能情况允许哪些处理、可观察的结果和代价。避免把猜测填成已知情况。可按 `../../examples/agent.json` 的多列样例整理。
2. 在仓库根目录运行 `node bin/probe-choice.cjs TASK.json`。也可用已安装的 `probe-choice`。若只有当前 Skill，保留与仓库的相对位置，或使用已安装命令。需要 Node.js 22.15 以上。
3. `measure` 时只提出当前第一步。说清要取得什么读数，以及两条不同回答将怎样影响后续动作。观察结果按 `{"size":[60]}` 等格式写成 JSON，再以 `--observed READINGS.json` 运行。实际动作仍按当前任务授权执行。
4. `decide` 时列共同可行处理，不强迫辨别所有情况。`outside` 时核对单位或新增情况。`unresolved` 时给出一组具体冲突读数，并说明它为什么会指向不同处理。不要把最高代价说成平均值。
5. 只使用用户确认的代价与范围。若无数据，可以先演示假设，不得把演示输出当现场测量或执行指令。
