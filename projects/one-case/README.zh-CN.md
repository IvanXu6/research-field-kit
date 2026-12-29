# 留一例

[English](README.md) · [Agent 使用说明](SKILL.md) · [MIT 许可](LICENSE)

“订单只保留编号。”拿 `CA-104 → 104` 做示范，三种改法都能通过。让使用编号的人选一次 `CN-2-032` 应当留下哪一段，把回答存成下次改代码时能跑的测试。

![同一个订单编号有 032、2-032、2032 三种读法](docs/preview.png)

在本机打开 [index.html](index.html)，选 **032**，点「试一次代码改动」，再「换个改法」。点「我的数据」就能换上自己的字符串。刷新前请下载要保存的内容。

## 拦下一次丢零

在本目录用 **Node.js 22 或以上版本**运行，无需安装依赖。这里假定业务方已确认要保留末段和前导零。

```sh
node bin/cases.cjs ask samples/order.json
node bin/cases.cjs keep samples/order.json --input CN-2-032 --expected 032 --out confirmed.json
node bin/cases.cjs verify confirmed.json samples/observed.json
```

第一步给出 `032`、`2-032` 和 `2032` 三种答案。最后一步会退出 1，指出实际得到了 `32`。只要拿到输入和输出，这条路径能核对任意语言的程序。

要让测试跟着项目走，可继续使用刚保存的 `confirmed.json`，试跑两个示例函数。

```sh
node bin/cases.cjs export confirmed.json --out case.test.cjs
node case.test.cjs samples/transform.cjs
node case.test.cjs samples/broken.cjs
```

依次得到 **PASS 2/2** 和 **FAIL 1/2**。如果改动是“只留最后三位”，这两条测试都会通过。再向业务方确认一个长编号，例如 `US-17296 → 17296`，才能拦住这种错。

## 换成自己的数据

- 照 [pool.json](samples/pool.json) 把已确认的输入和结果写成 `examples` 里的字符串对，把待选输入放进 `pool`。工具尝试分段、提取数字等简单规则，问剩余候选第一次出现分歧的输入。
- 已有几版实际输出时，照 [order.json](samples/order.json) 写 `drafts`。每版名称唯一，`cases` 恰好覆盖所有已知和待选输入。与已知答案冲突的版本会被排除。给出的答案都不对时可以另填。
- `verify` 读取[实际输出列表](samples/observed.json)，按字符串逐字核对。多余的行不计，漏行标为 `null`。`ask` 返回 `no_match`、`no_disagreement` 或 `done` 时，仍需人工判断有没有遗漏。
- 适合一行输入固定得到一行结果的转换。网页最多 50 行，每行 120 个 UTF-16 单元。命令行读取 UTF-8 JSON，每文件最多 8 MiB，已知 500 条、待选 100 条、候选 24 版，每个字符串最多 2048 个单元。编号要写成字符串。输出请用新文件名。

## 接入与复现

`require('./')` 提供 `ask(data)`、`keep(data, input, expected)`、`verify(data, results)` 和 `testCode(data.examples)`。命令行退出码 0 表示完成，1 表示出现回归，2 表示输入或文件错误。运行 `node tests/run.cjs` 验证，用 `node scripts/build.cjs` 重建网页。

所有比较在本地完成。JSON、生成的测试和错误信息可能包含原始数据。测试会执行传入的代码，只传明确受信任的同步 CommonJS 函数，并写明路径。陌生实现请用 JSON 核对。[Agent](SKILL.md) 应先取得用户确认的期望结果再保存。本项目及虚构示例按 [MIT 许可](LICENSE)提供。
