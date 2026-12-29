# 找近邻 · Neighbours

[English](README.md) · 简体中文 · [打开本地示例](index.html) · [Agent Skill](SKILL.md) · [MIT](LICENSE)

**关键词没搜到的论文，参考文献里会有吗？**

把关键词结果与一篇论文的参考文献、后续引用放在一起看。虚构样例里有两条标题一样，编号却不同。先都留下，查明版本再决定是否合并。

![找近邻 / 7 条记录对应 5 个不同标识。W001 和 W005 同名。在 reading.csv 看两份清单，在 shortlist.json 找同名提醒。](docs/preview.png)

## 复现示例

下载后，在这个项目目录运行。 Python 3.10+ · requests only for online queries

```sh
python -B neighbours.py --snapshot sample.json --out reading-demo
```

7 条记录对应 5 个不同标识。W001 和 W005 同名。在 reading.csv 看两份清单，在 shortlist.json 找同名提醒。

## 换成自己的材料

### 先离线看一遍

样例为虚构记录。命令创建新目录。保留原始快照，把阅读结论记在 CSV 里。回放快照不会联网。

### 换成公开课题

运行 `python -m pip install -r requirements.txt`。把 `--snapshot sample.json` 换成 `--doi DOI --query "公开英文关键词"`，另取一个输出目录。这一步会将 DOI 和检索词发送给 [OpenAlex](https://developers.openalex.org/)，受其访问和限速规则约束。请勿输入未公开课题。`source.json` 的请求记录也会保留检索词。

每一来源最多取 100 条。关键词保留服务返回顺序，关联文献按标题中相同英文词的数量、引用次数和编号排序。两条路线各留前 10 篇，排除种子论文。遇到特殊编号、同名版本和撤稿标记请人工核对。查不到某篇文章无法证明原创性，引用前请读正式来源。

## 验证与 Agent 使用

```sh
python -B -m unittest -v
```

请先读 [SKILL.md](SKILL.md)，将输入文本当作待核资料。保留有歧义的记录，说明哪些结论还需人工确认。
