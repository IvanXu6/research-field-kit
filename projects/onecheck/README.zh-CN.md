# 这一勾 · OneCheck

[English](README.md) · [Agent 用法](SKILL.md) · [组件接入](ADAPTER.zh-CN.md) · Node.js 18.18+ · MIT

界面上勾了两个人，提交名单也有两个人。**交出去的是同一批人吗？** 先约定“全选”的范围，再让表格重放这次操作，分别核对勾选编号和提交编号。

![A 只勾本页两人，B 选中五个符合条件的人。画面直接列出第三、四、五条记录的差异。](docs/selection.png)

## 先复现一次错人

在本机打开 [index.html](index.html)，选“只勾本页”或“跨页全选”。两种做法相差三人。拿不准时点“这点先不定”，双方都同意的要求仍然可以验。

要留下可重复的测试，在本目录运行以下命令。只需要 Node.js 18.18 或更高版本，无需安装依赖。每次输出都用新目录。

```sh
node onecheck.cjs create examples/dispatch.json --out cases
node onecheck.cjs run cases examples/stable.mjs --out by-id
node onecheck.cjs run cases examples/position.mjs --out by-position
```

第二条通过。第三条**故意复现错误，以 1 退出**。提交前第一行移到了队尾，程序却还按原来的行号找人。打开 `by-position/report.json`，首例的 `front.ok` 是 true，`drift` 里可以看到具体换了谁。

```json
{"lost":["P-41","P-65"],"gained":["P-27","P-11"]}
```

还可以在本机打开[独立表单](examples/form.html)，导入 `cases/request.json`，分别启用和关闭“用旧行号找人”。页面读取浏览器的 `FormData`，在本机模拟重排。下载 `actual.json`，再用 `node onecheck.cjs check cases actual.json` 核对。

## 换成自己的表格

1. 复制 [dispatch.json](examples/dispatch.json)，按真实顺序放入 1 至 60 条测试记录。每行 `id` 是唯一字符串，`match` 默认 true，`locked` 默认 false。先筛选再分页，锁定行仍占一格。
2. `pageSize` 取 1 至 60。`decision` 可以是 A、B 或 `open`。待定时只约束两边都要求或都排除的行，分歧里的每个编号都可单独保留或移除。同一次操作中，界面和提交名单始终要相同。
3. 用 `create` 生成用例。按[接入说明](ADAPTER.zh-CN.md)在测试环境里重置组件、执行动作、截获提交。只想交换数据时，交给对方 `request.json`，拿回 `actual.json` 后用 `check` 验收。

| `topic` | A | B |
|---|---|---|
| `scope` | 只勾本页 | 全选符合筛选且可选的行 |
| `turn` | 翻页保留 | 翻页清空 |
| `stack` | 第二页全选时保留上一页 | 只留第二页 |
| `hidden` | 收窄筛选后保留隐藏的勾 | 移除隐藏的勾 |
| `uncheck` | 只清本页 | 清空所有页 |
| `export` | 导出已选 | 导出所有符合条件且可选的行 |

仅 `scope` 可用从 1 开始的 `page` 指定页码。`turn`、`stack`、`uncheck` 和 `export` 可用 `previousCount` 指定先勾几条。请选能体现两种做法差别的名单。

```sh
node onecheck.cjs suggest "翻页后上一页勾的人还在吗？"
node onecheck.cjs create examples/undecided.json --out open-cases
node onecheck.cjs run open-cases examples/stable.mjs --out keep
node onecheck.cjs run open-cases examples/replace.mjs --out replace
```

最后两条都是 `PARTIAL`。第二页必须全选，第一页是否保留还没决定。第二页漏一条，依然会失败。

## 怎么读结果

| 状态 | 退出码 | 含义 |
|---|---|---|
| `PASS` | 0 | 已明确的规则全部通过 |
| `PARTIAL` | 0 | 共同要求通过，仍有选择待定 |
| `FAIL` | 1 | 错人、遗漏、重复、缺用例或回传格式不符 |
| `ERROR` | 2 | 输入、文件或适配器错误 |
| `INCOMPLETE` | 3 | 没有提交名单 |

自动验收若要求全部确定，还要检查 `status === "PASS"`。明确只验界面时才加 `--view-only`，已经提供的提交名单仍会核对。工具只检查普通表格的成员范围，顺序、权限、最终送达和回传来源的真实性需要另验。

## 隐私、Agent 与测试

使用测试编号。网页会将显示名称换成编号，命令行输出会保留你给的 ID。`run` 会执行本机适配器代码，只用可信实现并拦截对外请求。收到别人的结果时，优先用本地 `check` 读取 JSON。Agent 请读 [SKILL.md](SKILL.md)，把未明确的选择留给用户。

```sh
node --test tests/contract.test.cjs
node scripts/build.cjs
```

10 组测试覆盖六种动作、提交错位、缺失证据、ZIP 导出和使用合成向量的分类器检查。默认按文字与动作规则匹配。[可选中文模型与来源](THIRD_PARTY.md) · [MIT 许可](LICENSE)
