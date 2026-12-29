# Optional Windows CPU path

[简体中文](README.zh-CN.md) · [Base tool](../README.md)

The basic page and Node.js commands do not need Python. This path converts trusted local GWOSC files or computes a separate neural score for a 96-second pair. Run all commands from **two-station-review**, using 64-bit Windows, **CPython 3.12** and pip. Choose fresh output locations. Review the downloads before running them.

## Install into an isolated folder

```powershell
python -B -m pip --isolated --disable-pip-version-check install --no-deps --no-compile --no-cache-dir --only-binary=:all: --require-hashes --target ../pair-deps -r model/requirements-windows.txt
python -B -S tests/pair_test.py ../pair-deps
```

The [23-wheel lock](requirements-windows.txt) includes CPU PyTorch 2.9.1, ML4GW 0.9.0 and ml4gw-buoy 0.6.1. It covers the preprocessing imports used here. The local folder is selected explicitly at runtime. Keep it separate from global Python packages. The test creates synthetic HDF5 fixtures, checks GPS alignment and rejects an invalid data flag.

## Reproduce a score

```powershell
python -B -S model/weights.py fetch ../aframe.pt
python -B -S model/weights.py check ../aframe.pt
node bin/review.cjs sample --seconds 96 --out long.csv
python -B -S model/aframe.py long.csv --deps ../pair-deps --weights ../aframe.pt --out record.json
node bin/review.cjs scan record.json --out review.json
```

Only pip and `fetch` need a network. [ML4GW/Aframe](https://huggingface.co/ML4GW/aframe/tree/2bd04c8e5cce1fa6d6dbfadee457bd24e684a7a3) is a separate upstream download. The loader checks the 29,132,848-byte file and SHA-256 `ee1d1b47d622b008ec4fce39476239876af175fbfe3c3526819ad976b9699d3e`. Only run trusted dependencies and that checkpoint. Upstream terms apply to all downloads. No weights or observation files are distributed here.

The example is artificial noise, a chirp and a local burst. The highest 193-score mean is about **8.13 at 16.3125 s** in the displayed segment. The single-window score near 16.383 s is about 8.49. These summaries answer different questions. Neither determines the physical origin. Changing lag in the browser updates the correlation. The 11 neural probes were computed in Python.

Open **record.json** in [the local page](../index.html). It includes the final 32 seconds at float32 precision. Keep it private. **review.json** is a smaller summary. For your own model input use `H1,L1`, 196,608 paired samples at 2,048 Hz. The first 64 seconds provide noise context. The displayed start advances by 64 seconds.

## Convert two local HDF5 files

```powershell
python -B -S model/pair.py H1.hdf5 L1.hdf5 --gps 101 --seconds 32 --deps ../pair-deps --out pair32.csv
```

Replace the illustrative GPS start with an integer second covered by both files. Use the printed `rate` in `scan`. The 32-second mode preserves the input rate. The 96-second mode outputs 2,048 Hz and needs an extra second at both ends when downsampling. Inspect reported quality and injection flags before interpreting a pair. Follow [GWOSC acknowledgments](https://gwosc.org/acknowledgement/) when using those data.
