# 回到原格 · Tableback

[English](README.md) · [Agent 调用](SKILL.md) · [依赖和来源](SOURCES.md)

一张表里有两处 **63.8**，哪一处属于 Live？点出原格，把行名、两层表头和条件一起带走。下次复查，可以打开原图，也可以拿同一份 PDF 重跑。

![原图中橙框的值为 63.8。右侧显示文字层为 83.8，绿框标出对应的上下两层列名和行名。](docs/review.png)

### 不装软件先试一次

双击 [example.html](example.html)。自编样例第 2 页故意让原图显示 **63.8**，文字层写成 **83.8**。在右侧点「采用图像读数」→「加入已选」。点「跳到下一处」，看另一个 63.8 属于哪组。选「另存复核页」后离线重开，仍能看到更正前的读数。页面内置一次实际模型结果，双击网页本身不会重新推理。

### 用自己的 PDF

环境为 Windows x64 和 CPython 3.12。首次安装从 PyPI 获取依赖，环境建在当前项目的 `.venv`。进入工具目录运行以下命令。

```powershell
py -3.12 install.py
py -3.12 run.py --json doctor
py -3.12 run.py serve
```

此后也可以双击 `start.cmd`。打开本机 PDF，按物理页码跳转，拖动框住一张表，保留表头。点「读取表格」和要引用的格子。行名和列名只是候选。遇到换行的表头，点「点选表头」，在原图里依次点上层分组和指标，再点「完成选择」。可以输入条件、单位和更正理由。

- 「加入已选」保留这一格，「更新这一格」修改已经加入的记录。
- 「选中项 CSV」把原值、更正、行列、条件和坐标一起导出。制表只要整张原表时选「原始表格 CSV」。
- 「导出 JSON」便于用原 PDF 重跑。「另存复核页」便于下次离线接着看，含完整框选区域。
- 结束时点「结束」或在启动窗口按 Ctrl+C。只关浏览器不会关闭服务。

### 给另一个项目复用

```powershell
py -3.12 run.py --json preview examples/two-values.pdf --page 1 --out sheet.png
py -3.12 run.py --json extract examples/two-values.pdf --page 1 --box 48 156 552 322 --out first
py -3.12 run.py --json find first/record.json --value 63.8
py -3.12 run.py --json verify examples/two-values.pdf first/record.json
py -3.12 tests/smoke.py
```

第 1 页应找到 2 处。`first` 必须是新目录，含 `crop.png`、`matrix.csv`、`review.html` 和 `record.json`。页码从 1 开始。外框按左、上、右、下给出，以页面左上角为原点，单位 pt。预览图的点击位置按 PDF 宽高和 PNG 宽高等比换算。`find` 对自动读数匹配整格，忽略空白、兼容字符及数学负号差异。机器读数存入 `cells`，人工采用的值、行列、标签编号和备注在 `picks`。格号从 1 开始，原始索引 `row` 和 `col` 从 0 开始。改页、换方法或重框后需要重新确定格号。

成功返回 `{"ok":true,"data":...}`，退出码 0。错误返回 `{"ok":false,"error":{"type":...,"message":...}}`，退出码 2。`verify` 重跑自动结果，检查引用格号是否存在，统计更正数。`--source-only` 仅核原文件和局部渲染。字体、软件版本变化可能导致重放不一致。复算无法验证审阅者身份和结论。

| 安装命令 | 适用方法 | 约需下载 |
| --- | --- | --- |
| `py -3.12 install.py --profile lite` | `spacing` 按原生文字间距分格 | 11 MiB |
| `py -3.12 install.py` | 增加默认的 Camelot `stream` | 总计 79 MiB |
| `py -3.12 install.py --profile vision` | 增加 `dual` 和 `ocr`，本机 CPU | 依赖 102 MiB，模型 80 MiB |

把命令里的页码改为 2 并加 `--engine dual`，可看到原文和图像识字的差异。第 3 页的表只有图片，用 `--engine ocr`。每次输出请改用新目录。轻量档不会卸载既有组件。离线安装可以给 `--wheels 依赖目录`，图像版还要给 `--weights 权重目录`。[固定版本与文件校验](SOURCES.md)。未安装图像模型时，测试会明确跳过图像部分。

### 使用边界

只打开可信本机 PDF，支持未旋转的正常页面，文件不超过 120 MiB。服务只监听本机随机端口，每次启动生成新会话。Stream 会在项目内的临时目录写入 PDF，正常完成后清理。意外中断时请检查 `.read-*` 和 `.session-*`。目录应私有且可写，勿把运行目录直接公开。复核页和 JSON 包含整张选区的读数，可能包含隐藏文字。分享前检查内容。两种读法共用格子边界，可能同时读错。单位、脚注、实验条件和结论仍需看原页。

自写代码和原创模拟练习采用 [MIT](LICENSE)。依赖和模型文件沿用各自许可。
