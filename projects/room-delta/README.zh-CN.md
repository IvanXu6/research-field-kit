# 改哪单 · Room Delta

[English](README.md) · 简体中文 · [打开本地示例](index.html) · [Agent Skill](skills/room-delta/SKILL.md) · [MIT](LICENSE)

**总数没变，采购还要看哪一单？**

打开网页后点 **Same total**。C 室的三盏台灯变成两盏，D 室从一盏变成两盏。照旧买四盏也够，送到哪间却变了。展开 PO-43，看两处改动。

![改哪单 / PO-43 的净变化是 0，仍列入复核。](docs/preview.png)

## 复现示例

下载后，在这个项目目录运行。 Node.js 22.15+

```sh
node bin/room-delta.cjs examples/approved.csv examples/offset.csv
```

PO-43 的净变化是 0，仍列入复核。

## 换成自己的材料

[原清单](examples/approved.csv)用 `line_id,room_id,item,quantity,order_id` 五列。[修订清单](examples/offset.csv)去掉最后一列。文件用 UTF-8。排序时保留行号和前导零，每行只对应一张订单，同种物品使用同一单位。

缺一行要确认是否漏发，明确写 0 才按零处理。房号或物品变了，先回原清单核对。报告可能带完整清单，工具不会操作采购系统。

## 验证与 Agent 使用

```sh
node --test tests/check.cjs
```

请先读 [SKILL.md](skills/room-delta/SKILL.md)，将输入文本当作待核资料。保留有歧义的记录，说明哪些结论还需人工确认。
