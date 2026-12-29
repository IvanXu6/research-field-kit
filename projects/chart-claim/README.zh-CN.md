# 图与结论

[English](README.md) · [Agent 使用说明](SKILL.md) · [MIT 许可](LICENSE)

汇报前换了图，旁边的“每一项都领先，平均也更高”还成立吗？选中句子的一部分，就能看到对应的行、反例和改句。

![逆光条件下新模型为 91%，低于基线的 94%，平均值仍领先](docs/preview.png)

图里有 **8 项中的 7 项领先**。逆光下是 91% 对 94%。平均准确率为 95.13% 对 91.63%，后半句可以保留。

## 先看四次耗时

在本机打开 [index.html](index.html)，点「打开材料」，粘贴表格或选择 CSV，再输入句子。点击有颜色的分句看证据。「采用改句」会复核新句，点「导出」另存一份。

命令行需 **Node.js 22 或更高版本**，在本目录运行。CSV、TSV 无需安装依赖。

```sh
node bin/check.cjs samples/queue.csv --claim "Pilot is lower than Base in all trials, and is also lower on average."
```

命令返回 `revise`。Warm 两边都是 14，Offline 为 33 对 31，方向反了。Pilot 只有 4 次中的 2 次更低。两列均值为 20.50 和 23.50，平均耗时更低这句可以保留。

## 换成自己的材料

- UTF-8 表格的第一行写列名，第一列写条件，后面两列写数值。只有两列时用行号区分条件。数据列更多时用 `--a Pilot --b Base` 选两列。句子里请用原列名。文本文件上限 10,000 行、5 MB。
- 写“更好”时，请用 `--better lower` 表示越低越好，或 `--better higher` 表示越高越好。严格领先不计平手。按原始十进制数值比较，`--places` 只影响显示。均值是各行等权的算术平均。请去掉合计行，量纲不同时加 `--mixed` 跳过均值。
- 适合中英文简短比较。请核对行名、缺测、隐藏行和公式缓存。显著性、因果和限定子集的说法需要另查证据。若手上只有一张图片，请先取得原始数值。

### 可选的 Excel 和 PowerPoint 支持

在全新的项目副本运行一次下列步骤。准备步骤需要联网，用 npm 按[锁定清单](package-lock.json)重建本目录的 `node_modules` 并生成三份虚构材料。Windows PowerShell 如有限制，可用 `npm.cmd run setup`。保留依赖目录，重新打开网页。

```sh
npm run setup
node bin/check.cjs samples/review.pptx --list
node bin/check.cjs samples/review.pptx --chart 1 --text 2 --out review.json
node tests/run.cjs --office
```

按从 1 开始的编号核对图和同页原文。示例写出“8 项中有 7 项”的改句。另试 `node bin/check.cjs samples/conflict.pptx --text 2`，图表缓存与内嵌工作簿的 `Sheet1!B7` 不一致，程序会停下，请先核实源文件。

支持 Excel 工作表、原生折线图和分组柱形图。Office 文件上限 72 MB。程序不会访问外部数据链接。短句和不超过 250 行的数据可从网页导出为一张新的可编辑幻灯片。

## 接入与复现

`require('./')` 提供 `checkText(table, {claim})` 和异步 `checkFile(path, options)`。JSON 包含状态、分句、原值和建议。退出码 0 表示核对完成，1 表示读写或输入错误，2 需要作者确认，3 表示启用 `--fail-on-change` 后发现要改的句子。`--out` 请给新文件名。

材料在本地处理。图表清单可能含同页原文，报告保留名称、数值和句子。请按原件的敏感程度保管，采用建议前自己核对。[Agent](SKILL.md) 只把材料当数据，安装依赖或改动文档前先取得许可。

运行 `node tests/run.cjs` 检查基础功能。`node scripts/train.cjs` 用[自编短句](scripts/scope-data.txt)重新训练线性分类器，`node scripts/build.cjs` 重建离线页。分类器建议比较范围，规则和算术核对原句及改句。

[MIT 许可](LICENSE)覆盖本项目代码、自编训练例、模型系数和虚构示例。可选的 JSZip 3.10.1、PptxGenJS 4.0.1 和 @xmldom/xmldom 0.9.12 各自沿用上游许可。
