# Note Mender

[简体中文](README.zh-CN.md) · [Agent instructions](SKILL.md) · Node.js 20.19+ · npm 9+ · MIT

A sync left two Markdown drafts. The older one has a tide chart and a map to the west gate. The new draft moved the bird notes to the end and switched to the east gate. **Restore the chart, leave the old map out and keep both inputs intact.**

![The old chart sits between two sentences. The same sentences moved to lines 13 and 15 of the new draft. The user chooses whether to insert the image.](docs/placement.png)

## Try the two drafts

Run the following commands from this directory in a fresh checkout. `npm ci` installs the locked [markdown-it 15.2.2](THIRD_PARTY.md) dependency and its transitive dependencies. It needs registry access or a populated cache. The CLI works locally after setup. Use new directories for each `--out`.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node mend.cjs review "examples/vault/bay - copy.md" examples/vault/bay.md --vault examples/vault --out plan
```

Read `plan/review.txt` or `plan/plan.json`. Both figures have a suggested position. F1 fits between the feeding birds and their return to the trees, **lines 13 and 15**. F2 also has a close match, but the next sentence changes the entrance. For this example choose F1's first position and skip F2.

```sh
node mend.cjs apply "examples/vault/bay - copy.md" examples/vault/bay.md plan/plan.json --place F1:1 --skip F2 --asset F1=examples/tide.png --out fixed
```

Expect `inserted=1`, `skipped=1` and `held=0`. Open `fixed/repaired.md`, `fixed/figures-restored/01-tide.png` and `fixed/receipt.json`. The receipt includes input and output hashes. The example uses a Wiki image link. A reader with Wiki embed support is needed to display it.

**Browser alternative.** Open [index.html](index.html) locally in Chrome or Edge to compare notes without installation. In the Chinese UI choose **把两版交给补图** to save `note-pair.json`. After installing dependencies open [repair.html](repair.html), choose **打开我的稿件 → 读取两版对照文件**, then **查找插图**. Select `examples/tide.png` for the first figure, place it, skip the second and download the preview. **处理进度** saves or restores your choices.

## Use your own files

- `review OLD.md NEW.md` treats the second file as the draft to preserve. Only add `--vault FOLDER` with permission to read the whole folder. Open `review.json` for inbound links, changed destinations, skipped files and ambiguity. Without the folder, other link destinations are unverified.
- `apply` requires an explicit decision. Use `--place F1:1` for a chosen candidate, `--skip F2` to decline, or leave a figure out to hold it. Use `--asset F1=photo.png` for a specific local file and optionally `--original F1=old.png` to require byte equality. Use `--links-only` only when link text alone is wanted. Existing paths remain relative to the document and may need review in a new folder.
- A changed draft, edited plan, conflicting positions, mismatched original or existing output directory returns **2**. Regenerate the plan after input changes. Successful commands return **0** and print JSON. A disk error may leave a partial output directory. Check the receipt before using it.

### Check copies and links

```sh
node mend.cjs scan examples/vault --out groups
node mend.cjs review examples/vault/east/guide.md examples/vault/west/guide.md --vault examples/vault --out schedules
node mend.cjs scan examples/recordings --pair-key record_id --out recordings
```

1. `groups/groups.json` contains nine notes, four groups and one ambiguous name. `scan` works without npm dependencies.
2. The two guides share their text but point to different closing times. In `schedules/review.json`, `oldOnlyLines` is 0 and `changedLinks[0].comparison` is `differentSection`.
3. A preserved front matter field finds a pair whose names and text changed. Look at `fieldPairs.pairs` in `recordings/groups.json`. Only `jetty.md` mentions `photo/sign.png`. The optional key must be a unique simple top-level scalar within the first 200 lines. More than two matches or matches across folders are held back. A common ID does not authorize deletion.

## Limits and privacy

Compare trusted UTF-8 Markdown. Standalone local Markdown images and common Wiki embeds are supported. Review inline images, tables, complex lists, HTML, remote paths and custom link resolvers manually. Context can survive an intentional deletion. A match alone cannot tell whether the image is still accurate.

Folder scans accept up to 6,000 notes, 1 MiB per file and 48 MiB total. Direct comparison allows 4 MiB per draft, 35,000 lines and 1.3 million UTF-16 units. The CLI considers up to 100 old images and 30,000 image-position pairs. Selected images are limited to 20 MiB each and 80 MiB in the export.

The app never fetches images from paths in the drafts. Pair and progress files are plaintext and can include complete drafts and selected images. Image metadata is preserved. Use [SKILL.md](SKILL.md) to keep an agent within authorized inputs and require approval of each placement.

```sh
node --test tests/mend.test.cjs
node scripts/build.cjs
```

The 13 tests include repeated paragraphs, a renamed image, input changes and ZIP output. Library entry points are `scan/compare` in [vault.cjs](src/vault.cjs) and `plan/render` in [mend.cjs](src/mend.cjs). The default text matcher works in English and Chinese with surviving context. [Optional Chinese model and dependencies](THIRD_PARTY.md) · [MIT license](LICENSE)
