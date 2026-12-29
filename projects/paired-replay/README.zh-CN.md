# 提醒回放

[English](README.md) · 简体中文 · [Agent Skill](SKILL.md) · [MIT](LICENSE) · 0.1.0

假设团队每天只看四条提醒，换一种方法会多抓住哪件事？先分别选好四条，再对照同一批后续反馈。[九个虚构案例](examples/report.html)里，两边都说准 **2/4**。只有 A 找到了海报日期，只有 B 找到了无障碍入口。

![两种方法各有四个提醒名额，都命中两次，下面的两条记录只被一方说准。](docs/workflow.png)

### 用两条命令看分歧

在本目录按顺序运行。Python 3.11+ 标准库即可，无需模型和账号。完成后打开 `result/report.html`。

```sh
python -B replay.py freeze examples/predictions.csv --budget 4 --out locked
python -B replay.py score examples/predictions.csv --plan locked/plan.json --feedback examples/feedback.csv --out result
```

两边选中了相同的两条，只有一条共同命中，另外各有一条独自说准。B 还把两个名额用在没见到纠正的记录上，A 有一个名额的反馈无法判定。要自己筛选，可用 `report.json` 和 `decisions.csv`。

### 换成自己的记录

1. **看反馈前**先定好一条记录的单位、反馈时间范围、问题标签和名额。两种方法用同一批案例。按[预测表](examples/predictions.csv)填 1–3 分及对应问题。0 分表示不提醒，标签留空。平分按原来行序选，两边的正分条数都要够。
2. 执行 `freeze`。保留原始预测文件，单独保存打印的计划摘要。判定人只拿看不见排序的 `locked/feedback.csv` 和需要核对的案例依据。
3. 按[反馈表](examples/feedback.csv)的格式，每个编号填一次。已纠正选 `corrected`，写出真实问题标签，多个用 `|` 分隔。没见纠正选 `quiet`，反馈缺失或含糊选 `unclear`，后两种都不填标签。
4. 用填好的反馈表执行 `score`。有独立保存的摘要时，加 `--pin` 和摘要值。每步用新目录，输入或输出有问题时返回 2。

两份 CSV 都用 UTF-8 编码，表头与示例一致。每份最多 5000 条、10 MiB。编号和标签限 80 字符，以文字、数字或下划线开头，中间也能用空格、点和短横线。

### 给助手用时

按 [SKILL.md](SKILL.md) 把选名单与看反馈分开。输入仅用随机编号和通用问题标签，不放对话原文。报告包含全部编号和标签，留在本机。

入选的提醒要和实际标签完全一致才算命中。反馈不明仍占用名额。没人提出纠正也可能是问题没被发现。可查看 `tie` 判断结果对行序有多敏感。固定名额、同一人反复出现都可能让记录彼此相关，配对计数和精确检验只作描述。实际使用能省多少工时，还要另外测。

## 本机验证

```sh
python -B -m unittest -q
```
