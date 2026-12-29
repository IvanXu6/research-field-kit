# Connect a table

[English quick start](README.md) · [中文接口](ADAPTER.zh-CN.md)

Export one function from a trusted local module. Each call gets a fresh cloned `initial` and an `action`. The function can return a promise. Use [stable.mjs](examples/stable.mjs) and [grid.mjs](examples/grid.mjs) for runnable examples. The following sketch names the operations to implement for your own UI.

```js
export default async function exercise({initial, action}) {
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

- Preserve `initial.rows` order, stable IDs, `checked`, `page`, `pageSize`, `filter` and `source`. Filtering happens before pagination. `all` shows every row and `match` excludes nonmatches. Locked rows occupy a slot. Pages are one-based.
- For `manual` check rows individually. For `restored` restore the same checked state through your application's restore path. Perform exactly one of `selectHeader`, `selectPage`, `uncheckHeader`, `nextPage`, `applyFilter` or `export`. A filter action narrows `all` to `match`.
- Read the complete membership, including offscreen rows. For exports inspect the exported IDs. Independently capture the full outbound membership. Keep duplicates in both arrays. Expand bulk tokens only against local test fixtures. If no submission exists, omit `submitted` and disclose the gap.
- Remote or untrusted code stays outside this process. Exchange only `request.json` and `actual.json`. An example of one response row is `{"id":"this-list","ids":["K91"],"submitted":["K91"]}`. Put one row for **each** case inside `{"cases":[...]}`. Then run `node onecheck.cjs check cases actual.json` from your trusted copy.

## Library

```js
const {create, collect, evaluate} = require('./src/core.cjs')
async function run() {
  const contract = create(require('./examples/dispatch.json'))
  const {default: exercise} = await import('./examples/stable.mjs')
  const actual = await collect(contract.req, exercise)
  return evaluate(contract, actual)
}
run().then(report => console.log(report.status))
```

The browser API is `OneCheck.collect(request, exercise)` from [src/adapter.js](src/adapter.js). See [the native form](examples/form.html). Responses retain only the case ID and the two arrays. Claims about where the capture came from still need separate verification.
