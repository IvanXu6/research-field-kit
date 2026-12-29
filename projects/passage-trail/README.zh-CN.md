# 后来呢 · Passage Trail

[English](README.md) · 简体中文 · [打开本地示例](web/index.html) · [Agent Skill](skills/passage-trail/SKILL.md) · [MIT](LICENSE)

**报告还写着 18 人，原稿已经改了吗？**

网页里有六篇虚构的声音展手记。选“两座钟”的线索，顺着日期看团队为什么改用摸得到的箭头。下面的英文样例专门演示如何复查修订稿。

![后来呢 / 第 4 行原句是 “12 of 18”，修订后变成 “12 of 28”。请对着上下文确认改动。](docs/preview.png)

## 复现示例

下载后，在这个项目目录运行。 Python 3.11+ · optional mcp 2.4.1

```sh
python -B -m passage_trail --root examples/first search compass
```

第 4 行原句是 “12 of 18”，修订后变成 “12 of 28”。请对着上下文确认改动。

## 换成自己的材料

先运行 `python -m passage_trail --root examples/first pin brief.md 4 --out pin.json`。再运行 `python -m passage_trail --root examples/revised verify pin.json`。每次另取文件名。支持 UTF-8 的 Markdown 和纯文本。行号变了、数字改了或找到多处相近原文，都要再读原件。

摘录包含原句，浏览器可能保留本地记录。另有可读取指定目录的 MCP 服务，与总目录的服务分开。用 `python -m pip install ".[mcp]"` 安装，修改[配置样例](examples/mcp-config.json)，再用 `python -m passage_trail --root examples/first serve` 启动。只指定允许读取的目录。

字词检索不用模型。主动运行 `python tools/prepare_semantic.py` 才会下载[可选组件](web/licenses/README.md)。重新打开页面就能在本机做中文语义检索。点击外部链接才会访问相应网站。

## 验证与 Agent 使用

```sh
python -B -m unittest discover -s tests -v
```

请先读 [SKILL.md](skills/passage-trail/SKILL.md)，将输入文本当作待核资料。保留有歧义的记录，说明哪些结论还需人工确认。

未装 MCP 依赖时，传输测试自动跳过。
