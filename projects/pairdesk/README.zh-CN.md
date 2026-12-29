# 翻一对 · Pair Desk

[English](README.md) · 简体中文 · [打开本地示例](try-swap/index.html) · [Agent Skill](SKILL.md) · [MIT](LICENSE)

**评审两次都选右边，它选中的是同一份答案吗？**

读第 01 对。两句回答一模一样，其中一条却引用了另一家图书馆的规定。跟着答案编号看两次换位，再读引文。两次都选右侧，胜者已经换了。

![翻一对 / 7 对判断中，2 对胜者互换，1 对缺一次记录。第二个例子有 2 条由对变错、1 条由错变对、1 条缺参考。](docs/preview.png)

## 复现示例

下载后，在这个项目目录运行。 Python 3.10+

```sh
python -B pairdesk.py swap examples/swaps.jsonl
python -B pairdesk.py handoff examples/handoff.csv
```

7 对判断中，2 对胜者互换，1 对缺一次记录。第二个例子有 2 条由对变错、1 条由错变对、1 条缺参考。

## 换成自己的材料

### 换序

[每次判断一条](examples/swaps.jsonl)。`case_id,order,left,right,pick` 都是字符串。AB 和 BA 各记一次，左右编号互换，结果填 left、right 或 tie。可附 `text_left,text_right,evidence_left,evidence_right`，正文和引文要跟着编号走。缺一次的单独看。

### 换版

![用同一条借阅规定核对新旧答案](docs/handoff.png)

打开[第二个例子](try-handoff/index.html)。[CSV 每行](examples/handoff.csv)填写 `case_id,before,after`，缺 `reference` 则保留但不判对错。`alternate` 是**旧版的另一种决定**，试着切换同票处理方式，看哪些结论会变。程序按字符串精确比较。

两种模式都接受 UTF-8 CSV 或 JSONL。命令末尾加 `--out review1` 生成新目录和网页，加 `--out review2 --sqlite` 可再建索引。省略输出目录只打印汇总。想做成对对照时，让两条记录的 `match` 互指。网页可能含完整回答、备注和引文，请保留在本机。只看到胜者互换还无法判断原因。

## 验证与 Agent 使用

```sh
python -B -m unittest -v
```

请先读 [SKILL.md](SKILL.md)，将输入文本当作待核资料。保留有歧义的记录，说明哪些结论还需人工确认。
