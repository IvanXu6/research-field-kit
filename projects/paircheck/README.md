# PairCheck · 对一下

[简体中文](README.zh-CN.md) · [Agent skill](SKILL.md) · [Input formats](docs/INPUT.md) · [MIT](LICENSE)

Find the two places worth checking on a swatch board. Compare a reference photo with a new one, zoom in on the suggested slots and record what you actually found. Work stays on your computer.

![Two synthetic fabric boards. The orange and blue swatches at slots 3 and 10 trade places.](docs/board.png)

## Try it on a board

Open [index.html](index.html) in a recent Chrome or Edge. No server, account or key is required. The interface is in Chinese.

1. Select **3** or **10** in the opening example to see the same spot in both originals. **只换光** changes the lighting without moving anything.
2. Choose **翻背签** (back labels). Two swaps fit the gray swatches within the example tolerance. Both include **10**. Check the back of 10 and enter **2** as its original position to leave a single explanation.
3. For your photos, use **用我的照片**. Select the reference and the new shot (JPEG, PNG or WebP). Set rows and columns. In each image click the **centres** of the corner items clockwise from top left. For loose objects use **逐个点** and mark the same 4–144 positions in the same order. Select **开始核对**.
4. Check the boxes against the actual items. Select **记下核对结果** → **仍有疑问**, enter `3,10` and a note, then **记下并保存** → **工作单**. Use **打开工作单** to resume or **再核一张** to add a photo.

## Script a repeat shot

Run in the project directory with Node.js 22.13+ and no npm packages. Output names must be new.

```sh
node bin/paircheck.cjs inspect examples/cloth.json --work first.paircheck.json
node bin/paircheck.cjs batch first.paircheck.json examples/cloth-c.png --synthetic --work again.paircheck.json --out audit.csv
node bin/paircheck.cjs inspect again.paircheck.json --out readings.json
```

The first result has `decision.pairs = [[3,10]]`. The second is `quiet`. **Batch reuses the last marks.** Confirm that the camera, crop, image dimensions and board stayed fixed. Otherwise mark the next shot in the browser. `--synthetic` labels just the new example shots.

For your own data start with a browser work file or copy [cloth.json](examples/cloth.json) beside your two opaque 8-bit, non-interlaced PNGs. Replace the names and paths, remove `"synthetic": true` and set normalized `[x,y]` coordinates measured from the top left. Image paths must stay inside the manifest folder. Slots start at 1 in row order. The [Node library](lib/jobs.cjs) exposes `pack`, `append`, `report`, `summary` and `table`. [Format details and examples](docs/INPUT.md) are in Chinese.

## Read the result safely

- PairCheck compares local color and optional texture using deterministic rules. It has no trained weights. Glare, duplicated colors, moved grids or multiple swaps can make the result ambiguous. A quiet result leaves the order unverified.
- Only inspect the optional first guess if an independent record establishes **exactly one swap**. It can suggest a pair even on an unchanged board. Verify labels before moving anything.
- Only `*.paircheck.json` reopens. It contains processed photos, notes, marks and back labels. PNG sheets show image excerpts. CSV and JSON reports omit photos but may include notes. Keep originals separately. Check all exports before sharing.

## Verify

```sh
node tests/accept.cjs
node scripts/examples.cjs
node tests/browser.mjs
```

The last test needs Chrome or Edge. Set `PAIR_BROWSER` to its executable if discovery fails. `node bin/paircheck.cjs inspect examples/invalid.json` must exit 2 for unequal point counts. All sample images and the screenshot come from [procedural boards](app/fixtures.js). Optional still-photo conversion uses Python 3.10+ with [Pillow 11.2.1](requirements-photos.txt) installed separately in a virtual environment. The browser workflow needs neither.

For an agent, follow [SKILL.md](SKILL.md). Pass local files as arguments, keep review notes separate from software suggestions and never turn a guess into a confirmed move.
