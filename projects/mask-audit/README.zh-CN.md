# 色标考证 · Mask Audit

[English](README.md) · [Agent 用法](SKILL.md) · Python 3.10+ · MIT

同一块瓷片上既有裂纹，也有缺角，两张类别表都能答对。等你查“裂纹在哪里”，其中一张却会指向右上角的缺口。这个工具让你在接入检索或训练前，逐点核对像素编号的含义。

![左下角 (1, 3) 是裂纹，右上角 (5, 0) 是缺角。两份表对整图都答对了，只有一份把两处位置都答对。](docs/tray.svg)

## 先找出颠倒的两个点

在本目录执行。自带样例只用标准库。每次输出都要选新目录。

```sh
python -B -S mask_audit.py check examples/tray.json --root examples --out demo
```

打开 `demo/summary.txt`。两份表的整图名称都吻合 1/1。`manual` 的点位吻合 2/2，`reversed` 为 0/2。打开 `demo/report.json`，在 `records[0].checks.reversed.point_checks` 找 (1, 3)。编号为 1，核对点写着裂纹，表里却是缺角。

要让自动验收发现这次对调，明确指定检查哪张表。下面的反例会保留报告并以 **1** 退出。

```sh
python -B -S mask_audit.py check examples/tray.json --root examples --expect reversed --out rejected
```

## 换成自己的掩膜

1. 把下面两处 `examples/ids` 换成只放灰度编号图的目录。已有[同格式清单](examples/tray.json)可跳过第一条命令。
2. 先执行第一条。打开 `draft/input.json`，设置背景 `background`（默认 0）、可选忽略值 `ignore`，再填写 `maps`。样例可填 `{"mine":{"1":"裂纹","2":"缺角"}}`。对照原图或**独立标注**填写各点的 `label`，无法确定就保留 `null`。直接照抄待验表会让错误也通过。
3. 填好后执行第二条。只填表、没有命名任何点时，退出码应为 3。

```sh
python -B mask_audit.py inventory examples/ids --out draft
python -B mask_audit.py check draft/input.json --root examples/ids --expect mine --out checked
```

坐标从左上角 (0, 0) 起算，先横后纵。每图每个前景编号取一个真实像素，按行排列后取靠前的中位点。**一个点不能证明整块区域都对。** 同一编号有多个相隔区域时，请按需另加核对点。

- `items[].labels` 只填整张图的完整名称集合。手上只有片段描述就省略。`group` 仅记录来源分组。
- `colors` 指向同尺寸彩图，`palette` 填编号对应的 [红, 绿, 蓝]。报告同时比较红蓝互换的情况，不自动改色。
- 文件路径相对于 `--root`，用正斜杠分隔。拒绝绝对路径、上级目录和符号链接。按一对一名称表检查。每批最多 4,096 张图、12 份表，单文件 24 MiB，单图 2,500 万像素。

## 读懂验收结果

`summary.txt` 给人看。`report.json` 保留逐图结果、文件指纹、错误与候选表差异。`input.json` 可继续填写。遇到损坏图片时可能留下部分报告，需先看 `errors`。没有 `--expect` 时，0 只表示生成报告，表间仍可能有冲突。

| 指定 `--expect` 后的退出码 | 含义 |
|---|---|
| 0 | 每张图的每个前景编号都有对应的吻合点，所给证据相符 |
| 1 | 名称、编号或配色冲突 |
| 2 | 参数、路径或读取失败 |
| 3 | 证据不足，例如未命名核对点或指定色表不完整 |

纯文本 P2、P3 最大值须为 255。处理单帧 8 位灰度 L 或 RGB 的 PNG，需要在独立环境中运行 `python -m pip install -r requirements-png.txt` 安装 [Pillow 11.2.1](requirements-png.txt)，随后去掉 `-S`。程序拒绝调色板、透明通道和 16 位图，避免在转码时改变原编号。

运行 `python -B -S -m unittest discover -s tests` 会通过 11 组、跳过一组 PNG 测试。有 Pillow 时去掉 `-S`，即可运行 12 组。Python 接口见[测试](tests/test_masks.py)中的 `maskcheck.core.audit` 和 `gate`。

全程本机运行。报告可能含路径、坐标和业务名称，请妥善保存。Agent 按 [SKILL.md](SKILL.md) 只读获准目录，不能替人认定未知标签或改写掩膜。图解和矩阵均为自编示例。[依赖](THIRD_PARTY.md) · [许可](LICENSE)
