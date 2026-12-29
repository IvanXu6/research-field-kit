# Plane Ink

[简体中文](README.zh-CN.md) · [Agent skill](SKILL.md) · [Dependency pins](dependencies.json) · [Sources](SOURCES.md)

You know where a room is on a front-facing directory. A colleague sends a photo from an angle. Mark the room once, transfer the point to the second view and check it against a nearby landmark.

![Four matched corner pins align two synthetic views. The red ring lands on room A4 in both views.](docs/review.png)

## Try the manual workflow without installation

Open [manual.html](manual.html) locally in Chrome or Edge. Choose [A](examples/a.png) and [B](examples/b.png). Click the upper-left rivet in A, then the same one in B. Continue clockwise for the other three pairs. Mark the **A4** room on the right side of A. Check that the circle in B is over the same room. Verify another landmark independent of the four selected points.

**保存标注图** saves the annotated target. **导出坐标** saves the marks as JSON. Tab to a canvas, use arrows to move, Shift to accelerate and Enter to place a mark. Ctrl+Z or ⌘+Z undoes an edit. The manual page runs without a model.

## Match automatically

Use Windows x64 with CPython 3.12. Run in this folder, substituting `py -3.12` if needed.

```powershell
python install.py geometry
python run.py pair examples/a.png examples/b.png --point 750 336 --out pair.json --html board.html
python run.py render examples/a.png examples/b.png --record pair.json --png marked.png
```

Expect a target near **(731, 403)**. Open `board.html` to review the alignment. **手选四点** lets you replace the mapping without discarding your strokes. Export the adjusted coordinates and pass that JSON to `render`. Replace A and B with your own photos in the same order. Omit `--point` to start with an empty board.

The geometry profile uses SIFT, about 59 MB of dependencies. For optional CPU inference with the fixed [XFeat checkpoint](https://github.com/verlab/accelerated_features/tree/e92685f57f8318b18725c5c8c0bd28c7fe188d9a), run `python install.py full`, then add `--method xfeat` and choose new output names. The full profile totals about 187 MB. Both methods use the same geometric checks.

## Rebuild and test

The installer checks pinned public files and creates a local virtual environment. Prepare a mirror with `python install.py geometry --cache-only`, copy `.downloads` and run `python install.py geometry --offline "mirror"` on another machine. Use `full` in both commands for XFeat. No service or API key is required at runtime.

Run `python tests/check.py` for the geometric test, swapped input rejection, blank images and overwrite protection. Add `--full` after full setup. The [sample generator](examples/generate.py) draws the directory and defines the perspective transform. The test checks nine locations on this generated pair. Synthetic errors do not predict performance on your photos. `python build.py --out source.zip` packages the listed original files only.

## What to check

* Use two views of one flat surface. A raised component, a bent sign, repeated patterns or changing content can invalidate a point. Two versions of a document can align despite differing text.
* Use static JPEG, PNG or WebP images up to 28 MiB and 24 megapixels each, with sides between 32 and 10,000 pixels. Coordinates use pixels from top left after correcting orientation. Transparent areas are flattened on white.
* **For agents.** Inspect `located`, `predicted_xy`, `inside_image` and `inside_support`. Exit 3 indicates unreliable alignment. Offer four-point correction in the saved HTML. Exit 2 indicates an input, setup or path error. Never infer identity from a photo. The standalone HTML includes both images. Keep user data private and never publish results without permission.
* The [MIT license](LICENSE) covers original code and generated examples. See [sources](SOURCES.md) for the separately installed model and dependencies.
