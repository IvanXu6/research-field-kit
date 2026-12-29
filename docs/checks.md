# Reproduction notes · 复验记录

The 0.1.0 examples were exercised on Windows x64 with CPython 3.12.4 and Node.js 22.23.4. Each project was copied into a separate fresh folder. Installers used locked dependencies or preverified local copies of the required packages and standards data. Run checks before experimenting with your own files.

0.1.0 的 26 个项目分别在新的目录里运行过清单所列示例和测试。环境为 Windows x64、CPython 3.12.4、Node.js 22.23.4。安装时使用了锁定依赖或已核对过的本地缓存。

| Check / 检查项 | Observed / 结果 |
| --- | --- |
| [Catalogue](../catalog.json) | 26 project entries, each with two guides, an illustration, a skill and a runnable example. 26 个项目均可查到用法、配图、Skill 和样例。 |
| [Local directory](../index.html) | Both languages at 320, 390, 768, 860, 1150 and 1440 px. Opened all 24 HTML entry points at desktop and phone widths. 另有两个项目从说明或本机脚本启动。 |
| [Worked examples](../try_cases.py) | 2 flips, mass after a reading of 60, PO-43 with net 0, a chart claim requiring revision, inputs 20 and 21, and 3 additional correct displays on the specified subset. |
| [MCP transport](../test_bridge.py) | Python SDK 2.4.1. Eight tools and 19 calls, including bad inputs and out-of-range observations. 使用真实 stdio 子进程，也检查了错误输入。 |
| [Mask Audit](../projects/mask-audit/) | The standard library profile skips PNG. A separate run with Pillow 11.2.1 passed all 12 checks. 标准库模式跳过的 PNG 项已另行复验。 |
| [Chart Claim](../projects/chart-claim/) | CSV works before setup. Office tests ran after `npm run setup`. 表格示例无需安装，Office 测试另装依赖。 |
| PDF, video and geometry | Page Proof `text`, Which Second `cut`, Plane Ink `geometry`, Tableback `lite`. The examples exercise the indicated profiles. 这里列的是交付样例实测的配置，扩展模型另见各项目说明。 |

## Try a counterexample · 找一处反例

Open [Pair Desk](../projects/pairdesk/try-swap/index.html) locally. In record 01, both sentences match but the supporting excerpts cite different libraries. In [Room Delta](../projects/room-delta/index.html), choose **Same total**. Order PO-43 still covers four lamps even after one moves between rooms.

用本地页面打开“翻一对”的第 01 条。两份回答相同，依据却来自不同馆区。再到“改哪单”点 **Same total**，PO-43 的总数仍为四盏，配送位置却变了。

These are reproducible functional examples. A study of real usage would need separate evidence on decisions, errors and actual users. The checks above do not measure model accuracy in an unseen domain.

这些检查能复现工具行为。要判断它对实际研究工作的帮助，还需要观察真实使用者的决策和错误。
