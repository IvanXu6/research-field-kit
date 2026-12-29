# One Case

[简体中文](README.zh-CN.md) · [Agent instructions](SKILL.md) · [MIT](LICENSE)

A developer is asked to keep the number from an order code. Three changes all turn `CA-104` into `104`. Ask the person who uses the number what `CN-2-032` should become. Save that answer as a regression test.

![Three possible outputs for a single order code, including the leading zero](docs/preview.png)

Open [index.html](index.html) locally in a modern browser. Pick **032**, try a change, then try another. The Chinese interface also accepts your strings under **我的数据** (my data). Export the result before refreshing.

## Catch a lost zero

From this directory, run **Node.js 22+**. No package installation is needed. Assume the owner has confirmed that the final segment, including leading zeros, is required.

```sh
node bin/cases.cjs ask samples/order.json
node bin/cases.cjs keep samples/order.json --input CN-2-032 --expected 032 --out confirmed.json
node bin/cases.cjs verify confirmed.json samples/observed.json
```

The first command returns `032`, `2-032` and `2032`. The last command deliberately exits 1. The observed output is `32`. This JSON-only route works for outputs produced in any language.

To run a reusable test against the two bundled, readable implementations, continue with the same `confirmed.json`.

```sh
node bin/cases.cjs export confirmed.json --out case.test.cjs
node case.test.cjs samples/transform.cjs
node case.test.cjs samples/broken.cjs
```

Expect **PASS 2/2**, then **FAIL 1/2**. Both confirmed examples would still pass a change that kept only the last three characters. Confirm a longer case such as `US-17296 → 17296` to catch that bug.

## Use your own strings

- Start with [pool.json](samples/pool.json). `examples` contains confirmed input/output string pairs, `pool` holds new inputs. The tool tries simple operations such as splitting and extracting digits. It asks about the first disagreement among retained candidates.
- To compare actual versions, copy the [order.json](samples/order.json) format. Give each draft a unique name and a `cases` array covering every known and pending input exactly once. Versions that contradict known answers drop out. You can keep a different answer.
- `verify` takes a [list of actual input/output pairs](samples/observed.json). It compares exact strings. Extra outputs are ignored and a missing one is reported as `null`. `ask` may return `no_match`, `no_disagreement` or `done`. None certifies a transformation.
- Use deterministic, single-input transformations. The page takes up to 50 lines of 120 UTF-16 units. CLI input is UTF-8 JSON up to 8 MiB per file, 500 confirmed cases, 100 pending inputs, 24 drafts and 2,048 units per string. Keep leading zeros as strings. Choose new output filenames.

## Integrate and test

`require('./')` provides `ask(data)`, `keep(data, input, expected)`, `verify(data, results)` and `testCode(data.examples)`. CLI exits 0 on completion, 1 for a mismatch and 2 for an input or file error. Run `node tests/run.cjs` and rebuild the page with `node scripts/build.cjs`.

Processing is local. JSON, generated tests and errors can contain the exact input. A generated test executes its target as code. Use only trusted synchronous CommonJS functions and pass the path explicitly. Prefer JSON verification for unfamiliar implementations. [Agents](SKILL.md) must obtain the intended answer from the user before saving it. This tool and its fictional examples are [MIT licensed](LICENSE).
