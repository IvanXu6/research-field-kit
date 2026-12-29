# 过目

[English](README.md) · 简体中文 · [Agent Skill](SKILL.md) · [MIT](LICENSE) · 0.1.0

你审过一个 ZIP，几天后同事代交。文件名、大小都一样，**里面的规则还一样吗？** 能直接交原件时，用原件最省事。交接时如果只能保留一份小记录，可以用它核对同事手上的附件。

用新版 Edge 或 Chrome 在本机打开 [index.html](index.html)。点 **试一个换错版本的例子**，再点 **换成同名文件**。在虚构工单里，等了 35 分钟的人按原版 20 分钟的规则已经转到人工，新版却要等 90 分钟。两包各自的校验清单都通过。

![等了 35 分钟，原版转人工，新版还在机器人手里，两份校验清单都通过。](docs/workflow.png)

### 看看哪里变了

在本目录用 Python 3.11+ 运行，无需安装第三方包。首行根据[自编文本](fixtures.py)在新目录生成三个小型 ZIP。源码不带压缩包。

```sh
python -B fixtures.py --samples-only sample
python -B lastlook.py compare sample/swapped/handoff.zip --base sample/reviewed/handoff.zip --out files.json --html review.html
```

打开 `review.html`，变化的是 `policy.json` 和校验清单。`files.json` 里能看到 `byte_match=false`。这里 `compare` 成功表示比较已经完成，是否接受新规则仍由人决定。

### 自己保管原版记录

用 `record` 记录亲自看过的原件，JSON 放在打包程序改不到的地方。逐条运行下面的命令，最后两条会按预期返回 1。

```sh
python -B lastlook.py record sample/reviewed/handoff.zip --inventory --out kept.json
python -B lastlook.py check sample/reviewed/handoff.zip --ref kept.json
python -B lastlook.py check sample/swapped/handoff.zip --ref kept.json
python -B lastlook.py check sample/repacked/handoff.zip --ref kept.json
```

| 核对结果 | 含义 |
| --- | --- |
| 0 · `same_version` | 核对时与原版逐字节一致 |
| 1 · `different_version` | 压缩包有变化，逐项记录可以指出改了哪些文件 |
| 1 · `same_files_different_zip` | 内部文件相同。示例中只改了打包日期 |
| 1 · `manifest_error` | 包内校验清单未通过 |
| 2 | 输入有误、格式不支持或输出已存在 |

网页只比对整包大小和 SHA-256。命令行在内存读取 Store 或 Deflate 格式，不解压到磁盘。每个 ZIP 最多 32 MiB，展开后最多 64 MiB，最多 512 项。若根目录有 `SHA256SUMS.txt`，应覆盖其他所有文件。`compare` 可用 `--scope` 指定预期改动的路径，例如 `{"changed":["policy.json","SHA256SUMS.txt"]}`。

### 给助手用时

按 [SKILL.md](SKILL.md) 核对，不执行、提交或替人批准附件。核对失败后，不要拿待交包重新生成依据来消掉差异。记录没有审核人签名，同时换掉文件和记录就无法发现。省略 `--inventory` 可以不记录内部文件名。HTML 预览可能有原文，请在本机保管。

## 本机验证

```sh
python -B -m unittest -q
```
