# Sources and reproducible setup

The original code, the synthetic three-page exercise, screenshots of that exercise and test fixtures are covered by the project [MIT license](LICENSE). No package binaries, downloaded papers or model files are part of this source tree.

* [Camelot 2.3.0](https://github.com/camelot-dev/camelot/releases/tag/v2.3.0), MIT. [Stream](https://camelot-py.readthedocs.io/en/latest/user/how-it-works.html) uses selectable text and spaces to infer table structure. Tableback supplies a manually selected area.
* [pypdfium2 5.16.1](https://pypi.org/project/pypdfium2/5.16.1/) and [Pillow 11.3.0](https://pypi.org/project/pillow/11.3.0/) render and locate text. The former lists BSD-3-Clause, Apache-2.0 and dependency notices, the latter MIT-CMU. Retain the actual distribution notices when handling binaries.
* [LynxTSR 0.2.0](https://pypi.org/project/lynxtsr/0.2.0/) and [fixed model files](https://huggingface.co/Torvexlabs/lynxtsr/tree/9a985514171f39415ec3fbc7f21082254da95d97) list Apache-2.0. See [upstream notices](https://github.com/torvexlabs/lynxtsr/blob/v0.2.0/NOTICE) for the PaddleOCR components. The optional CPU reader uses [ONNX Runtime 1.32.0](https://pypi.org/project/onnxruntime/1.32.0/) and [OpenCV](https://pypi.org/project/opencv-python-headless/4.11.0.86/). Only the vision installer requests the nine FP32 and vocabulary files in [the manifest](locks/weights.json).
* [ReportLab 4.4.10](https://pypi.org/project/reportlab/4.4.10/) is only needed to regenerate the sample. All images inside the exercise are renderings of the original synthetic table. The image-only version and deliberately conflicting text layer are teaching examples. No external corpus is used.

Use Windows x64 and CPython 3.12. Pinned wheels are listed in [lite](locks/lite.txt), [stream](locks/stream.txt), [vision](locks/vision.txt) and [sample](locks/sample.txt). With a connected machine and a new directory named `mirror`, prepare the wheel files using:

```powershell
py -3.12 -m pip download --require-hashes --only-binary=:all: -r locks/vision.txt -d mirror
```

For offline vision installs, use the nine names from the manifest at the fixed revision above. Copy the files to a directory named `models`. The installer checks the expected byte counts and SHA-256 before use.

```powershell
py -3.12 install.py --profile vision --wheels mirror --weights models
```

For a minimal mirror, use `lite.txt` and install with `--profile lite --wheels mirror`. A normal connected install needs none of these local paths. The installer contacts PyPI and, for vision, Hugging Face. PDF processing uses neither service.

To regenerate the teaching material in a fresh copy with network access for setup, run these commands. The two builder scripts replace the sample files.

```powershell
py -3.12 install.py --profile vision --sample-builder
.\.venv\Scripts\python.exe -I -B examples/make_example.py
.\.venv\Scripts\python.exe -I -B examples/build_review.py
```
