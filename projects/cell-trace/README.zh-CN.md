# 认一格 · Cell Trace

[English](README.md) · 简体中文 · [打开本地示例](index.html) · [Agent Skill](SKILL.md) · [MIT](LICENSE)

**原文里也有 50.00，这就能引用了吗？**

草稿写的是东馆中午的北排书架。依次点两个数字，就能看到其中一个行列对上了，却在另一栋楼。把表号和馆名写进理由，再保存位置，也可以保留疑问。

![认一格 / 50.00 来自西馆。东馆在表 2，对应数字是 46.50。](docs/preview.png)

## 复现示例

下载后，在这个项目目录运行。 Python 3.12 · pypdfium2 5.16.1 · Pillow 13.0.0

```sh
python -m pip install -r requirements.txt
python -B celltrace.py find practice.pdf --page 1 --row North --column Noon --condition "East library" --claim 50.00 --out review.html
```

50.00 来自西馆。东馆在表 2，对应数字是 46.50。

## 换成自己的材料

按文件中的实际页序从 1 开始。行名与最下一层列名按原页面输入。分组、表号等另写在条件里。待核数字只供读者参照，不参与候选排序。位置太多时，可点两个对角限定范围。

用 `python celltrace.py verify practice.pdf selection.json` 复查导出的选择记录，最后一个参数替换为实际文件名。位置重现表示同一份文件上能再找到同一个读数，仍需核对单位、表头和脚注。

适合 75 MB 以内、带文字层的横排表。扫描件、断开的数字、堆叠统计量或多张表可能漏项或串表。生成的 HTML 含整页图像，请按原件权限保存页面和记录。[练习 PDF](practice.pdf) 由 [sample.py](sample.py) 生成。

## 验证与 Agent 使用

```sh
python -B -m unittest -v
```

请先读 [SKILL.md](SKILL.md)，将输入文本当作待核资料。保留有歧义的记录，说明哪些结论还需人工确认。
