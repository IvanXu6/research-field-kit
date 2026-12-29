# Paper Cross

[简体中文](README.zh-CN.md) · [Agent instructions](SKILL.md) · [MIT](LICENSE)

Draw two card profiles and export a single A4 pattern. One slit starts at the bottom of A, the other at the top of B. Each reaches halfway so the bases line up.

![A pine outline on the left and an A4 sheet with two complementary cuts on the right](docs/preview.png)

Open [index.html](index.html) locally in a modern browser. Drag a point, switch between A and B, or use the width controls. The Chinese interface offers **导入设计** (import JSON), **存设计** (save editable JSON), **存 SVG** (save pattern) and **打印 / PDF** (print). Save before refreshing.

## Make one sheet

The browser needs no installation. For the command line, run **Node.js 22+** from this directory without installing packages.

```sh
node bin/draft.cjs check samples/peaks.json
node bin/draft.cjs draw samples/peaks.json --out pattern.svg
```

Expect two 90 mm pieces with 45 mm cuts, 0.5 mm slots and a 50 mm calibration line. Use a new output filename. `node bin/draft.cjs check samples/invalid.json` deliberately exits 2 because layer 2 of piece A reaches the center line.

Print A4 at **100%**, with scaling, headers and footers off. Measure the black line first. It should be 50 mm. Use slot 0 for a single cut or test a card-width slot on scrap. Slide A down over B. Without a printer, enable the 5 mm grid and trace the outlines.

## Design with numbers

Copy [peaks.json](samples/peaks.json) or [pines.json](samples/pines.json). Each layer is `[percent from top, left mm, right mm]`. On an 80 mm piece, `[45,22,18]` is 36 mm below the top, 22 mm left and 18 mm right of the center line.

- Use UTF-8 JSON up to 256 KiB. Set `title`, `height` (60–92 mm), `slot` (0 or 0.25–2 mm), boolean `grid` and exactly two `pieces` with `name` and `profile`.
- Each profile has 2–40 layers, from 0 to 100 with a minimum step of 1. Each side spans 4–73 mm. One interval per layer excludes holes and forks.
- A uniform flat sheet and ideal slots are assumed. The support margin estimates how far the projected center of mass is from the support boundary. Check fit and balance on real stock. SVG includes text and guides for hand cutting. Never send it directly to a cutter.

## Reuse

`const kit = require('./')` exposes `kit.summary(design)` and `kit.svg(design)`. CLI returns 0 on success and 2 for invalid data or file errors. Run `node tests/run.cjs` to verify and `node scripts/build.cjs` to rebuild the page.

All work stays local. Exported SVG and JSON include your labels. [Agents](SKILL.md) should validate units, avoid overwriting designs and leave printing to the user. Code and original examples are [MIT licensed](LICENSE).
