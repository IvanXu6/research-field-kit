# Two Station Review

[简体中文](README.zh-CN.md) · [Agent instructions](SKILL.md) · [Optional CPU model](model/README.md) · [MIT](LICENSE)

Two synchronized sensors each recorded 32 seconds. Compare the strongest local match with the strongest single-channel contrast. Export a quarter-second of original samples for another person to inspect.

![Two spectrograms with a paired change at 16.387 seconds and a single-channel burst at 13.623 seconds](docs/preview.png)

Open [index.html](index.html) locally in a modern browser. In the Chinese interface use **归零** (reset), **对齐** (align) and **单台更突出** (one station stands out). Toggle **全部 32 秒** for the full record. Click the plot or use the arrow keys. **导出记录** saves a summary and note. **截取 CSV** saves two unshifted traces plus relative seconds.

## Try a known delay

Run from this directory with **Node.js 22+**. No packages or real observations are required.

```sh
node samples/compare.cjs
node bin/review.cjs sample --out pair.csv
node bin/review.cjs scan pair.csv --rate 2048 --out summary.json
node bin/review.cjs clip pair.csv --rate 2048 --at 13.625 --out excerpt.csv
```

The synthetic pair peaks near **16.387 s** with correlation −0.910 after shifting L1 right by 7 analysis samples (6.84 ms). A burst on L1 stands out near **13.623 s**. The CSV excerpt has 512 sample pairs plus a header. Always use a fresh output filename.

The two rankings search seconds 12 to 20. The first maximizes absolute local correlation over lags from −10 to +10 at 1,024 Hz. The second finds an unusually strong patch on one time-frequency map relative to the other. Even independent noise has a top-ranked patch. Try `node bin/review.cjs sample --mode quiet --out noise.csv` and scan that file. Use rankings to choose where to look. They cannot establish a discovery, an instrument fault or a calibrated probability.

## Bring a pair

Choose **打开文件** (open) or replace `pair.csv`. Supply exactly 32 seconds in UTF-8 with an `H1,L1` header, either column order, and two finite values per row. No timestamps or gaps. At 2,048 Hz this means 65,536 pairs. Allowed rates are 1,024, 2,048, 4,096, 8,192 and 16,384 Hz. File limit 32 MiB. Confirm synchronization and acquisition quality at the source. A short excerpt cannot be reimported as a full input.

`--gps` sets the start time. `--at` chooses a relative second. A manual `--lag` changes the comparison, never the exported samples. A summary stores times and notes without the raw traces. Keep the source to repeat the analysis. CLI exit codes are 0 for completion and 2 for input or file errors.

## Reuse and verify

`const review = require('./')` exposes `review.scan(review.source(csv, {rate: 2048}))`. See the [runnable example](samples/compare.cjs). Run `node tests/run.cjs` to verify and `node scripts/build.cjs` to rebuild the page. [Agent instructions](SKILL.md) cover safe local use.

The base tool uses signal processing. [Optional Windows instructions](model/README.md) show HDF5 conversion and CPU inference on 96 seconds with separately installed packages and an explicitly fetched Aframe model. Model records contain the final 32 seconds of samples. Keep records, clips and notes local unless sharing is authorized.

The [MIT license](LICENSE) covers this code and generated examples. No external observations, weights or third-party software are bundled. Separate downloads retain upstream terms.
