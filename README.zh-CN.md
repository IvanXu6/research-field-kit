# 科研工具箱 · Research Field Kit

[English](README.md) · 简体中文 · [工具目录](index.html) · [Agent 接入](docs/agents.md) · [机器可读目录](catalog.json)

**先拿一个结果，查清它从哪儿来。** 论文里同一个数字出现了两次，该引哪一格？评审两次都选右边，选中的还是同一份吗？准备发送的压缩包，和刚刚检查过的那份相同吗？这里有 26 个可以单独使用的工具，每个都带样例、预期结果、测试和 Agent Skill。

![离线目录里的东馆示例，北排在中午的读数是 46.50%。](docs/field-zh-CN.png)

## 先试一个问题

下载并解压整个仓库，用近期版本的浏览器打开 [index.html](index.html)。先点“西馆”，再点“东馆”。草稿里的 50.00 确实出现在原页，但同时满足“东馆、北排、中午”的只有 46.50。进入[认一格](projects/cell-trace/README.zh-CN.md)，就能在原页上把证据圈出来。

首页和使用说明都有中英文版，部分工具界面使用中文。GitHub 上的 HTML 链接显示源码，下载后在本机打开才能操作。

| 手头的问题 | 从这里开始 | 最该看哪里 |
| --- | --- | --- |
| 论文里的数字能引用吗？ | [查原页](projects/page-proof/README.zh-CN.md) → [认一格](projects/cell-trace/README.zh-CN.md) | 先找页，再核对行、分组、列名和单位。 |
| 要把 PDF 表格转成 CSV | [回到原格](projects/tableback/README.zh-CN.md) | 让原图和读数并排。样例故意放入了一个文字层识别错误。 |
| 换个顺序，评审为什么改口？ | [翻一对](projects/pairdesk/README.zh-CN.md) | 跟着回答编号走，同时读两次的引文和平局记录。 |
| 图更新了，结论还能保留吗？ | [图与结论](projects/chart-claim/README.zh-CN.md) | 4 行中有 2 行推翻了“每次都更低”，但平均值确实更低。 |
| 需求说不清，如何写测试？ | [留一例](projects/one-case/README.zh-CN.md) → [接棒](projects/decision-witness/README.zh-CN.md) | 先确认一条例外怎么处理，再找能区分版本的输入。 |

箭头表示推荐的核对顺序。每个项目独立运行，输入格式见各自说明。

## 用命令行试一遍

在仓库根目录使用 Python 3.11 或更新版。前四条命令只用标准库。最后一条还需 Node.js 22.15 或更新版，会依次检查六项计算。

```sh
python -B fieldkit.py verify
python -B fieldkit.py find "PDF table"
python -B fieldkit.py guide pairdesk
python -B projects/pairdesk/pairdesk.py swap projects/pairdesk/examples/swaps.jsonl
python -B try_cases.py
```

7 组虚构判断里，有 2 组胜者互换，1 组缺一次判断。打开第 01 组，两份回答逐字相同。再读下方引文，才会发现其中一份引用了另一家图书馆的规定。换序记录能告诉我们哪里值得查，至于原因，还要看评审当时读到了什么。

![翻一对同时展示两份回答、引文和换序后的选择。](projects/pairdesk/docs/preview.png)

## 按任务找工具

点工具名看中文用法，点 Skill 看 Agent 如何选择输入、运行和解释结果。运行环境这一列对应命令行示例，另装的模型和依赖见各项目说明。

### 论文、测量与结论

| 工具 | 能解决的问题 | 运行环境 | Agent |
| --- | --- | --- | --- |
| [认一格](projects/cell-trace/README.zh-CN.md) | 对照论文原页的表头、分组和行列，选出引用数字的位置或保留疑问。 | Python | [Skill](projects/cell-trace/SKILL.md) |
| [找近邻](projects/neighbours/README.zh-CN.md) | 对照关键词和引用关系，找漏读的论文，保留同名版本。 | Python | [Skill](projects/neighbours/SKILL.md) |
| [图与结论](projects/chart-claim/README.zh-CN.md) | 换掉答辩图表后，找到“一直更好”的例外，保住仍成立的分句，另存可编辑副本。 | Node.js | [Skill](projects/chart-claim/SKILL.md) |
| [查原页](projects/page-proof/README.zh-CN.md) | 核对 PDF 里的数字究竟对应哪一行、哪一列，把遗漏条件补回摘录后导出带标记的原页。 | Python · Win x64 | [Skill](projects/page-proof/SKILL.md) |
| [回到原格](projects/tableback/README.zh-CN.md) | 框取 PDF 表格，导出单元格矩阵、页面裁剪和位置记录。 | Python · Win x64 | [Skill](projects/tableback/SKILL.md) |
| [后来呢](projects/passage-trail/README.zh-CN.md) | 保存原句和出处，再查修订稿里的数字、标题或位置有没有变。 | Python | [Skill](projects/passage-trail/skills/passage-trail/SKILL.md) |
| [留色台](projects/spectral-desk/README.zh-CN.md) | 给同一组展品比较换灯效果，估计只量一处该量哪里，检查复拍灰阶。 | Node.js | [Skill](projects/spectral-desk/SKILL.md) |
| [双台回看](projects/two-station-review/README.zh-CN.md) | 把两份同步观测对齐，找出两台最像和单台更突出的两个时刻，连同备注导出原始切片。 | Node.js | [Skill](projects/two-station-review/SKILL.md) |

### Agent 与模型评测

| 工具 | 能解决的问题 | 运行环境 | Agent |
| --- | --- | --- | --- |
| [翻一对](projects/pairdesk/README.zh-CN.md) | 把换序评审和模型交接还原到每一条，查胜者互换、同票和由对变错。 | Python | [Skill](projects/pairdesk/SKILL.md) |
| [再测一次](projects/probe-choice/README.zh-CN.md) | 在多种可能都说得通时，决定先查哪项信息，或指出还无法确定的原因。 | Node.js | [Skill](projects/probe-choice/skills/probe-choice/SKILL.md) |
| [接棒](projects/decision-witness/README.zh-CN.md) | 找出区分程序版本的最少几行，也能拆开提示变多与实际答对的变化。 | Node.js | [Skill](projects/decision-witness/skills/decision-witness/SKILL.md) |
| [留一例](projects/one-case/README.zh-CN.md) | 让业务方确认两种实现意见不一的那一行，带走能拦住下次误改的独立测试。 | Node.js | [Skill](projects/one-case/SKILL.md) |
| [这一勾](projects/onecheck/README.zh-CN.md) | 把表格全选、翻页或导出的范围变成可复跑的验收用例，核对界面和实际提交名单是否换人。 | Node.js | [Skill](projects/onecheck/SKILL.md) |
| [提醒回放](projects/paired-replay/README.zh-CN.md) | 让两种检查方法各报同样多的问题，揭晓下一次反馈后查清各自抓住了哪几件事。 | Python | [Skill](projects/paired-replay/SKILL.md) |

### 文件与交付

| 工具 | 能解决的问题 | 运行环境 | Agent |
| --- | --- | --- | --- |
| [留哪份 · 图归原处](projects/note-mender/README.zh-CN.md) | 把同步后多出来的两份 Markdown 拿来对照，检查同文链接的去向，找回移位插图并导出另存的副本。 | Node.js | [Skill](projects/note-mender/SKILL.md) |
| [过目](projects/lastlook-zip/README.zh-CN.md) | 把待交 ZIP 与检查时独立保留的记录比对，原件不在时也能找出哪些文件发生变化。 | Python | [Skill](projects/lastlook-zip/SKILL.md) |
| [改哪单](projects/room-delta/README.zh-CN.md) | 核对房间清单修订，追踪影响哪些采购单，包括数量相抵的调动。 | Node.js | [Skill](projects/room-delta/skills/room-delta/SKILL.md) |

### 实物与图像

| 工具 | 能解决的问题 | 运行环境 | Agent |
| --- | --- | --- | --- |
| [色标考证](projects/mask-audit/README.zh-CN.md) | 接入像素级分类数据时，核对编号、颜色、整图名称和指定点，找出检索结果含两类却把位置说反的情况。 | Python | [Skill](projects/mask-audit/SKILL.md) |
| [对号](projects/region-check/README.zh-CN.md) | 重叠查看两版标记，找到漏掉和多画的区域。另可框选图中相似的零件。 | Node.js | [Skill](projects/region-check/skills/region-check/SKILL.md) |
| [隔空画](projects/plane-ink/README.zh-CN.md) | 在指示牌或面板的正面照片上画圈，把标记带到另一角度的照片上，导出坐标与标注图。 | Python · Win x64 | [Skill](projects/plane-ink/SKILL.md) |
| [对一下](projects/paircheck/README.zh-CN.md) | 用参照和复拍照片核对样品位置，给疑问留底，下一次接着查。 | Node.js | [Skill](projects/paircheck/SKILL.md) |
| [借光 · 十字插片纸样](projects/paper-cross/README.zh-CN.md) | 画两条轮廓，自动排成一页带互补插缝、50 毫米校准线的 A4 纸样，可打印或照格描。 | Node.js | [Skill](projects/paper-cross/SKILL.md) |

### 讲解与视频

| 工具 | 能解决的问题 | 运行环境 | Agent |
| --- | --- | --- | --- |
| [上台之前 · 字幕版](projects/before-stage-lite/README.zh-CN.md) | 对比两遍讲解的字幕，指出改口、补充或漏掉的数字和对应时间。 | Node.js | [Skill](projects/before-stage-lite/SKILL.md) |
| [别切](projects/cut-cues/README.zh-CN.md) | 用带左右标记的字幕教导播排镜，先看别的镜头会怎样变化，再把单句例外和可迁移的剪法分开。 | Python | [Skill](projects/cut-cues/SKILL.md) |
| [余光](projects/cue-glance/README.zh-CN.md) | 找出字幕里被旧镜头漏掉的短回应，回看几秒，只把选中的一处叠回原片。 | Node.js | [Skill](projects/cue-glance/SKILL.md) |
| [哪一秒](projects/which-second/README.zh-CN.md) | 从无声录屏找出一次界面变化，改选被跟错的字段，导出片段和对应时间记录。 | Python · Win x64 | [Skill](projects/which-second/SKILL.md) |

## 接入 AI Agent

先读 [SKILL.md](SKILL.md) 或查询 [catalog.json](catalog.json)。文件路径相对仓库根目录，命令要在每个条目的 `cwd` 内运行。执行前先确认输入和输出位置。[接入说明](docs/agents.md)给出了完整的两行样例和参数表。

要启用可选的 stdio MCP 服务，请先新建并激活独立的 Python 3.11 或更新版环境，再到仓库根目录运行下面三条命令。

```sh
python -m pip install -r requirements-mcp.txt
python -B test_bridge.py
python -B client_config.py
```

最后一条打印本机 JSON 配置，加 `--toml` 可以换成 TOML。确认配置再加入客户端，别把含本机路径的结果提交到仓库。启动命令是 `python -B fieldkit.py serve`。根服务有 **2 个检索工具**，可查询全部 26 个项目。另有 **6 项计算**，来自 5 个项目。换序汇总用 Python，其余 5 项用 Node。根服务不接受调用方指定的文件路径。

## 数据与验证

- 在刚下载的副本上运行 `verify`，检查清单里的文件内容和入口。可选构建可能改动文件。校验清单只能用于比对内容，不能单独证明来源。
- 首页使用本地素材，演示数据均为虚构或合成。[留色台](projects/spectral-desk/README.zh-CN.md)的光谱比较还需另行取得标准数据。安装依赖、下载模型、打开外部链接和明确发起 [OpenAlex 检索](projects/neighbours/README.zh-CN.md)时可能联网。
- 各工具要求的依赖版本有差异，建议分开安装。表中 Win x64 示例使用 CPython 3.12。色标考证的标准库测试会跳过可选的 Pillow 检查，详见[复验记录](docs/checks.md)。
- 导出的网页和报告可能包含原文、页面图像、媒体、文件名或选择记录。真实输入与输出请另存到仓库以外。可读文件夹的[后来呢服务](projects/passage-trail/README.zh-CN.md)单独运行，只给它指定允许访问的目录。
- 原创代码、说明和样例采用 [MIT 许可](LICENSE)。另行安装的依赖、模型和标准数据按各自条款使用，来源见具体工具说明。
