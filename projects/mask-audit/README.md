# Mask Audit

[简体中文](README.zh-CN.md) · [Agent instructions](SKILL.md) · Python 3.10+ · MIT

Check a segmentation label map before using it for search or training. Two maps can agree that a tile has a crack and a chipped corner, yet point to opposite places when someone asks for the crack.

![The 6 by 5 example. Both maps agree on the two labels. Only one puts the crack at (1, 3) and the chip at (5, 0).](docs/tray.svg)

## Find the swap

From this directory, run the built-in example. Python's standard library is enough. Use a fresh output directory for each command.

```sh
python -B -S mask_audit.py check examples/tray.json --root examples --out demo
```

Open `demo/report.json`. Both maps have `image_agree = 1`. Under `maps`, `manual.point_agree` is 2 and `reversed.point_agree` is 0. In `records[0].checks.reversed.point_checks`, look at (1, 3). The pixel ID is 1. The reference says crack (裂纹), but the reversed map says chipped corner (缺角).

To require a specific map, run the deliberately failing check below. It writes the evidence and exits **1**.

```sh
python -B -S mask_audit.py check examples/tray.json --root examples --expect reversed --out rejected
```

## Check your own masks

1. Start with a directory of grayscale IDs. Replace `examples/ids` in both commands with your directory. If you already have a manifest, follow [the sample](examples/tray.json) and skip inventory.
2. Generate the draft. In `draft/input.json` set `background` (default 0), optional `ignore` IDs and `maps`, for example `{"mine":{"1":"crack","2":"chip"}}`. Check the proposed points against the original image or an **independent** annotation. Enter labels in the same vocabulary, or leave `null`. Never derive these answers from the map being checked.
3. Run the second command once the draft is ready.

```sh
python -B mask_audit.py inventory examples/ids --out draft
python -B mask_audit.py check draft/input.json --root examples/ids --expect mine --out checked
```

Point coordinates are zero-based (x, y) from the upper left. Set `items[].labels` only if you know the complete image label set. Omit it for a partial caption. `group` is descriptive. Optional `colors` and `palette` compare actual RGB triples and the red/blue swap. Paths use forward slashes below `--root`. Absolute paths, parent traversal and symlink entries are refused.

The draft proposes one real pixel per foreground ID in each image. **One matching point cannot validate an entire region.** Add points for separate regions when needed. A table must map each foreground ID to a distinct name. Use at most 4,096 images and 12 maps per batch, 24 MiB per file and 25 million pixels per image.

## Read results safely

`summary.txt` is a Chinese overview. `report.json` contains per-image checks, hashes, `errors` and `contrasts`. `input.json` is an editable copy for another pass. A damaged image can leave a partial report. Without `--expect`, zero means the report was produced even when mappings conflict.

| Exit with `--expect` | Meaning |
|---|---|
| 0 | Every observed image-ID pair has a matching named point and supplied checks agree |
| 1 | Label, mapping or palette conflict |
| 2 | Input, path or read failure |
| 3 | Insufficient evidence, including uncovered IDs or an incomplete declared palette |

Plain P2 and P3 Netpbm files use max value 255. For single-frame 8-bit L or RGB PNG, install [Pillow 11.2.1](requirements-png.txt) in an isolated environment with `python -m pip install -r requirements-png.txt` and omit `-S`. Palette-indexed, alpha and 16-bit images are rejected. Do not rescale class IDs.

`python -B -S -m unittest discover -s tests` runs 11 checks and skips one PNG check. With Pillow, omit `-S` to run all 12. Python callers can use `maskcheck.core.audit(spec, root)` and `gate(report, "mine")` as in [the tests](tests/test_masks.py).

Everything runs locally. Reports contain paths, coordinates and labels. Keep them private. Agents should use [SKILL.md](SKILL.md), open only authorized data and never rewrite a mask or mark an uncertain label as verified. The illustration and matrices are synthetic. [Dependencies](THIRD_PARTY.md) · [License](LICENSE)
