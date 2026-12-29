# 让自己的组件回答验收题

[回到入口](README.zh-CN.md) · [English](ADAPTER.md)

每例初始状态由 `initial.rows`、`checked`、`page`、`pageSize`、`filter` 和 `source` 给出。页面从 1 计数。filter 为 all 时显示全部，为 match 时先去掉不匹配的行。锁定行不可选，仍占一个位置。非当前页的已选行也计入结果。

下面是接应用的示意。把函数名换成已有的挂载、交互、拦截和读状态方法。完整可跑版见 [grid.mjs](examples/grid.mjs) 和 [stable.mjs](examples/stable.mjs)。

```js
export default async function exercise({initial,action}) {
  const table = await mountFreshTestTable(initial)
  try {
    await table.perform(action)
    const ids = action === 'export'
      ? await table.readExportedIds()
      : await table.readSelectedIdsAcrossPages()
    const payload = await table.collectPayloadWithNetworkBlocked()
    return {ids, submitted: payload.rowIds}
  } finally {
    await table.dispose()
  }
}
```

- `selectHeader` 点全选表头。 `selectPage` 在已有选择后勾满当前页。 `uncheckHeader` 清掉表头的勾。 `nextPage` 翻到下一页。 `applyFilter` 从 all 变为 match。 `export` 读取导出结果，不用勾选缓存代替。source 为 manual 时逐条选择，restored 时由程序恢复。
- 真实组件在另一个环境时，取出验收包的 `request.json`，逐例重置并运行，回传 `{"cases":[{"id":"this-list","ids":["K91"],"submitted":["K91"]}]}` 这种结构，保留全部例子和原始重复值。初始状态与规则分开保存。响应须覆盖每个用例一次。提交对象为动作对应的完整名单，不是增量变更。
- 没有提交步骤就不生成 submitted，并在核对时明确加 `--view-only`。不要用 ids 人工填满 submitted。若是服务端展开“全选匹配项”令牌，在测试数据上展开并核对 ID，不接触生产服务。
- 适配器在当前 Node 进程执行，能读取本地文件。不要加载外部回传的 JS。要避免执行对方代码，使用受信任项目中的 `node onecheck.cjs check cases actual.json`。

## 直接作为库

```js
const { create, collect, evaluate } = require('./src/core.cjs')
async function run() {
  const plan = create(require('./examples/dispatch.json'))
  const { default: exercise } = await import('./examples/stable.mjs')
  const result = await collect(plan.req, exercise)
  return evaluate(plan, result)
}
run().then(report => console.log(report.status))
```

浏览器可以直接加载 `src/adapter.js` 并调用 `OneCheck.collect(request, exercise)`。见[表单例子](examples/form.html)。每例会复制初态，回传时只保留用例号及两个 ID 数组。Node 主命令验证用例和规则是否来自同一次选择，无法验证操作者或提交材料的身份。
