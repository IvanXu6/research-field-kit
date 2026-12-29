# Tableback · Keep a number tied to its PDF cell

[简体中文](README.zh-CN.md) · [Agent instructions](SKILL.md) · [Dependencies](SOURCES.md)

A table has two cells that read **63.8**. Which one belongs to the live run? Pick the cell on the page, include both header levels and save the reading with its coordinates. Another reader can reopen the crop or replay the extraction against the original PDF.

![The highlighted cell says 63.8. Its hidden text layer says 83.8. The highlighted headers specify Rewrite and Live.](docs/review.png)

### Try it without installing anything

Open [example.html](example.html) locally. The UI is in Chinese. In the synthetic second page the visible image says **63.8** and a deliberately faulty text layer says **83.8**. Select **采用图像读数** (use pixels), then **加入已选** (add). **跳到下一处** visits the other occurrence. **另存复核页** saves a self-contained review with the original reading and your edits. The example contains actual output of the optional CPU models. Opening it runs no model.

### Use your own PDF

Tested on Windows x64 with CPython 3.12. Run from this folder. Setup downloads only software from PyPI into a local virtual environment. No key, cloud processing or global install is required.

```powershell
py -3.12 install.py
py -3.12 run.py --json doctor
py -3.12 run.py serve
```

Or open `start.cmd` after setup. Choose **打开本机 PDF**, select the physical page and drag a rectangle around one table, including its headers. Select **读取表格**. Click a number and review the proposed labels. **点选表头** toggles one or more header cells. Add a condition such as the unit or split. Choose **加入已选**. Use **导出 JSON** for replay, **选中项 CSV** for analysis, or **另存复核页** for offline review. **原始表格 CSV** always contains the automatic readings. **结束** or Ctrl+C stops the local process. Closing the browser alone leaves it running.

### Command line

```powershell
py -3.12 run.py --json preview examples/two-values.pdf --page 1 --out sheet.png
py -3.12 run.py --json extract examples/two-values.pdf --page 1 --box 48 156 552 322 --out first
py -3.12 run.py --json find first/record.json --value 63.8
py -3.12 run.py --json verify examples/two-values.pdf first/record.json
py -3.12 tests/smoke.py
```

Expect two matches, plus `crop.png`, `matrix.csv`, `review.html` and `record.json` in a **new** directory. Coordinates are PDF points from top left in left, top, right, bottom order. The page index starts at 1. Pixel coordinates in the preview must be rescaled by the reported page width and height. `find` tests automatic cell text after normalizing whitespace, Unicode compatibility forms and minus signs. Unaltered snapshots are stored in `cells`. Reviewer values, linked header IDs and notes live in `picks`. Cell IDs use one-based row and column indices within one extraction. The numeric `row` and `col` fields are zero-based. Do not reuse IDs across tools, engines or crops.

All data commands support `--json` before the verb. Success returns `{"ok":true,"data":...}` with exit 0, failures return `{"ok":false,"error":{"type":...,"message":...}}` with exit 2. `verify` replays the automatic extraction, checks referenced cell IDs and counts manual changes. `--source-only` compares the source hash and crop rendering only. Replays depend on consistent fonts and software versions. Human interpretations and authorship require separate evidence.

| Installation | Available methods | Approximate download |
| --- | --- | --- |
| `py -3.12 install.py --profile lite` | `spacing` for selectable text with regular gaps | 11 MiB |
| `py -3.12 install.py` | Adds `stream`, the default Camelot text reader | 79 MiB total |
| `py -3.12 install.py --profile vision` | Adds `dual` and `ocr` on CPU | 102 MiB of wheels plus 80 MiB of pinned model files |

Use `--engine dual` on page 2 to compare native text with the image on a shared grid. Use `--engine ocr` on page 3, where the table has no text layer. A lighter profile does not uninstall existing packages. For offline setup pass `--wheels DIRECTORY` and, for vision, `--weights DIRECTORY`. See [sources and pins](SOURCES.md). The smoke test skips vision unless installed.

### Handling sensitive work

The service binds to a random loopback port and uses a per-session secret. Use trusted local PDFs up to 120 MiB with unrotated pages. A short-lived worker may write the PDF inside a temporary project folder during Stream extraction. Normal completion removes it. After a crash, inspect `.read-*` and `.session-*` locally. Make sure the installation folder is private and writable. Do not publish working directories. HTML and JSON include the entire table region, possibly including invisible text. Check outputs before sharing. Always inspect the original page, its notes and conditions. A shared grid can put two lines into the same cell even when both readers agree.

Project code and original synthetic exercises are licensed under [MIT](LICENSE). Dependencies and optional model files retain their own terms.
