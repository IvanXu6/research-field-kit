# 接棒 · Decision Witness

[English](README.md) · 简体中文 · [打开本地示例](index.html) · [Agent Skill](skills/decision-witness/SKILL.md) · [MIT](LICENSE)

**工单等到第几分钟，才看得出三个版本的区别？**

只测第 5 和第 120 分钟，三条规则给出的去向都一样。再试 20、21 两分钟，就能看到转交人工的条件差在哪。

![接棒 / 121 个输入里选出 20 和 21。整列输出一样的版本仍然无法区分。](docs/preview.png)

## 复现示例

下载后，在这个项目目录运行。 Node.js 22.15+

```sh
node bin/witness.cjs pick examples/variants.csv
```

121 个输入里选出 20 和 21。整列输出一样的版本仍然无法区分。

## 换成自己的材料

`pick` 读取 [CSV](examples/variants.csv)，第一列是 `input`，后面 2 至 7 列分别填各版本输出。找到的最小集合只覆盖这份表。哪个版本正确，要看已确认的规则。

模型换版时，打开[显示核对页](audit.html)或运行 `node bin/witness.cjs audit examples/predictions.csv`。即使没显示，也保留模型原先的选择。`show_before` 和 `show_after` 填 0 或 1，方便查明是模型答对了，还是系统多展示了原本就对的答案。导出记录可能包含输入内容，请在本机保管。

## 验证与 Agent 使用

```sh
node --test tests/check.cjs
```

请先读 [SKILL.md](skills/decision-witness/SKILL.md)，将输入文本当作待核资料。保留有歧义的记录，说明哪些结论还需人工确认。
