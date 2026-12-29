# Spectral Desk · 留色台

[简体中文](README.zh-CN.md) · [Agent skill](SKILL.md) · [Input tables](docs/INPUT.md) · [CIE data notice](reference/NOTICE.md)

Which replacement lamp keeps a set of samples closest to its original appearance? Compare spectra, explore which single measurement might change your decision, or check whether two gray references agree. Everything runs locally. The interface is in Chinese.

![Synthetic flower under two lamps. Lamp A minimizes the worst change, while two of the three samples individually prefer B.](docs/desk.png)

## First check, no download

Open [index.html](index.html) in recent Chrome or Edge. The **检查灰阶** tab shows a pair of synthetic gray readings. The two red-channel changes cannot share one scale factor at the default tolerance. Check the exposure and reflections before using this pair. **用我的数据** accepts your own [gray.csv](examples/gray.csv).

For scripts use Node.js 22.13+ from this directory. No npm packages are required.

```sh
node bin/spectral-desk.cjs gray examples/gray.csv --synthetic
```

Expect `gray.state = "retake"`. With `examples/still.csv` the result is `compatible`. This only checks the gray readings.

## Compare two lamps

Spectral calculations require the [CIE 1931 2° observer](reference/NOTICE.md). The following one-time command requests **only** the public CIE table and checks its published SHA-256. No sample files are sent.

```sh
node scripts/prepare.cjs --download
node scripts/prepare.cjs --check
node bin/spectral-desk.cjs compare examples/lamps.csv examples/materials.csv --synthetic
```

To prepare offline, supply the original CSV with `node scripts/prepare.cjs --from CIE_xyz_1931_2deg.csv`. For browser-only use, select **按样品选灯** → **载入标准表** in `index.html` and choose the [original file](https://files.cie.co.at/Publications-datasets/CIE_xyz_1931_2deg.csv) each session.

After setup, open **ready.html** for the full offline desk. The example uses three synthetic samples. The same lamps win different comparisons.

| Goal | Lamp A · 甲灯 | Lamp B · 乙灯 | Choose |
|---|---:|---:|---|
| Worst change · 最大变化 | 5.62 | 7.43 | A |
| Average change · 平均变化 | 4.88 | 4.62 | B |

Lower ΔE₀₀ means a closer estimated match. Switch to **平均变化** or add `--goal average`. For your samples use UTF-8 CSV, one row per wavelength. [Lamp columns](examples/lamps.csv) start with `nm`, then the reference power spectrum and alternatives. [Material columns](examples/materials.csv) hold reflectances from 0 to 1. Cover 380–780 or 400–700 nm with steps no larger than 10 nm. Omit `--synthetic` for real inputs.

## Would measuring one spot help?

```sh
node bin/spectral-desk.cjs measure examples/lamps.csv examples/calibration.csv examples/rgb.csv examples/spots.csv --synthetic --work before.spectral.json
node bin/spectral-desk.cjs resume before.spectral.json --reading examples/reading.csv --work after.spectral.json --out visit.csv
```

**只量一处** suggests 松绿 (pine green). In this constructed case the reading changes B to A. The point with the widest spread was 雾蓝 (mist blue). The model fits kernel ridge regression locally on your chart data. It tests nearby calibration errors to estimate which measurement could reduce the worst change. It needs two candidate spectra, a chart with paired spectra and RGB, and sample RGB captured under the same settings. A photograph alone cannot supply these inputs. [Formats](docs/INPUT.md) and [method](docs/METHODS.md) give the details in Chinese.

## Limits, privacy and tests

- Treat `blocked` or `choice: null` as unresolved. Shiny, fluorescent and emitting materials, uneven light and a poorly matched chart can undermine the estimates. Verify the result on the actual samples. Screen previews are approximate.
- Only `*.spectral.json` restores work. It contains the input tables. Reports can include names and predicted spectra. Review them before sharing. The [Agent skill](SKILL.md) covers safe local processing.
- `node tests/accept.cjs` runs gray and setup checks in a clean checkout. Run it again after preparation for the full suite. `node scripts/examples.cjs` verifies the generated fixtures. Browser tests use `node tests/setup.mjs` and, after setup, `node tests/browser.mjs`. Set `SPECTRAL_BROWSER` to a Chrome or Edge executable if needed.
- [MIT](LICENSE) covers this project's code and original synthetic examples. The optional CIE table and its copy in `ready.html` retain [CC BY-SA 4.0](reference/NOTICE.md). Keep generated files local.
