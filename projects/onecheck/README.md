# OneCheck

[简体中文](README.zh-CN.md) · [Agent instructions](SKILL.md) · [Adapter guide](ADAPTER.md) · Node.js 18.18+ · MIT

A table shows two checked rows. The submission contains two IDs. **Are they the same two?** Choose a selection rule, replay it against an adapter, and see which rows changed between the screen and the submit handler.

![OneCheck's local browser example. A selects the two eligible rows on this page. B selects all five matching rows.](docs/selection.png)

## Try a real mismatch

From this directory, open [index.html](index.html) locally for the Chinese interface. Choose A to select this page, B for all matching rows, or leave the difference open. The two panels show exactly which rows each option includes.

For a repeatable CLI run, use Node.js 18.18 or newer. No package installation is needed. Use new output directories.

```sh
node onecheck.cjs create examples/dispatch.json --out cases
node onecheck.cjs run cases examples/stable.mjs --out by-id
node onecheck.cjs run cases examples/position.mjs --out by-position
```

The first adapter passes. The last command **intentionally exits 1**. A row moved before submission and the second adapter still used its old position. Open `by-position/report.json`. In the first case `front.ok` is true, yet `drift` shows the replacement.

```json
{"lost":["P-41","P-65"],"gained":["P-27","P-11"]}
```

For an actual browser form, open [examples/form.html](examples/form.html) locally. Import `cases/request.json` and run it twice, once with the old-position checkbox on. The form captures browser `FormData` and simulates the reorder without sending anything. Download `actual.json` and check it with `node onecheck.cjs check cases actual.json`.

## Use your own component

1. Copy [dispatch.json](examples/dispatch.json). Use 1–60 unique string IDs in real display order. Each row has `id` and optional `match` (default true) and `locked` (default false). Filter first, then paginate. Locked rows still occupy a slot.
2. Set `pageSize` to 1–60. Use `decision` A, B or `open`. With `open`, only shared requirements bind. Each disputed ID is unconstrained **individually**. The selected and submitted IDs must still agree.
3. Generate cases with `create`. Replay them in a resettable test environment using the [adapter contract](ADAPTER.md). For JSON-only verification exchange `request.json` and `actual.json` and use `check`.

| `topic` | A | B |
|---|---|---|
| `scope` | Current page | All eligible matches |
| `turn` | Keep previous selections after turning the page | Clear them |
| `stack` | Add the second page | Replace with the second page |
| `hidden` | Keep checked rows hidden by a narrower filter | Drop them |
| `uncheck` | Clear this page | Clear every page |
| `export` | Export selected rows | Export all eligible matches |

For `scope` only, `page` starts at 1. For `turn`, `stack`, `uncheck` and `export`, `previousCount` controls the initial selection. Pick inputs where the alternatives differ.

```sh
node onecheck.cjs suggest "Should selection persist when changing pages?"
node onecheck.cjs create examples/undecided.json --out open-cases
node onecheck.cjs run open-cases examples/stable.mjs --out keep
node onecheck.cjs run open-cases examples/replace.mjs --out replace
```

Both runs return `PARTIAL`. The second page must be selected. The first page is undecided. A missing row on page two still fails.

## Interpret the result

| Status | Exit | Meaning |
|---|---|---|
| `PASS` | 0 | All specified requirements hold |
| `PARTIAL` | 0 | Shared requirements hold with a decision still open |
| `FAIL` | 1 | Mismatch, duplicate, invalid response or missing case |
| `ERROR` | 2 | Invalid input, file or adapter error |
| `INCOMPLETE` | 3 | Missing submission evidence |

For strict CI require `status === "PASS"`. Use `--view-only` only when explicitly checking the UI alone. Supplied submissions are still checked. Results cover flat membership, not ordering, permission checks, delivery or the authenticity of reported data.

## Privacy, agents and tests

Use synthetic IDs. The browser replaces display labels with row codes. CLI files retain your IDs. `run` executes adapter code in Node, so only use a trusted local implementation with outbound actions blocked. For untrusted responses use the local `check` command on JSON. Agents should follow [SKILL.md](SKILL.md) and leave choices open unless the user decides.

```sh
node --test tests/contract.test.cjs
node scripts/build.cjs
```

The 10 tests cover all six actions, both adapters, incomplete evidence, ZIP export and the optional classifier with synthetic vectors. The default build uses text rules and example matching. [Optional local Chinese encoder and sources](THIRD_PARTY.md) · [MIT license](LICENSE)
