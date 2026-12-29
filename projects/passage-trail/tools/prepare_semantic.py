"""Optional local model bootstrap. Reads pinned assets only; no package execution."""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import tarfile
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
REV = "75c43b069aac4d136ba6bc1122f995fedcfd2781"
MODEL = "https://huggingface.co/Xenova/bge-small-zh-v1.5/resolve/" + REV + "/"
ASSETS = {
    "ort.tgz": ("https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.22.0.tgz",
                "e293551f9d36d003e293d0f2937fee7b3dfdcef76d71d1449b55e2d4157c7aea"),
    "model_quantized.onnx": (MODEL + "onnx/model_quantized.onnx",
                             "15b717c382bcb518ba457b93ea6850ede7f4f1cd8937454aa06972366cd19bcc"),
    "tokenizer.json": (MODEL + "tokenizer.json",
                       "48cea5d44424912a6fd1ea647bf4fe50b55ab8b1e5879c3275f80e339e8fae26"),
}
OUTPUT = "bcc55954425749a90d87e6a5f5f124000d9e37017dd5e0accda43a3fb206e4ab"


def obtain(name, cache):
    url, expected = ASSETS[name]
    if cache:
        data = (cache / name).read_bytes()
    else:
        with urllib.request.urlopen(url, timeout=90) as response:
            data = response.read(30_000_000)
    if hashlib.sha256(data).hexdigest() != expected:
        raise SystemExit("File verification failed: " + name)
    return data


def encode(b):
    return base64.b64encode(b).decode("ascii")


def bundle(cache):
    source = io.BytesIO(obtain("ort.tgz", cache))
    with tarfile.open(fileobj=source, mode="r:gz") as tg:
        def get(name):
            return tg.extractfile("package/dist/" + name).read()
        obj = dict(ort=re.sub(r"(?m)^//# sourceMappingURL=.*$", "", get("ort.wasm.min.js").decode()),
                   mod=get("ort-wasm-simd-threaded.mjs").decode(),
                   wasm=encode(get("ort-wasm-simd-threaded.wasm")))
    obj["onnx"] = encode(obtain("model_quantized.onnx", cache))
    vocab = json.loads(obtain("tokenizer.json", cache))["model"]["vocab"]
    obj["vocab"] = [k for k, v in sorted(vocab.items(), key=lambda kv: kv[1])]
    data = ("// BAAI bge-small-zh-v1.5, Xenova Q8 / ONNX Runtime Web v1.22.0. See ../licenses.\n"
            "window.BGE_DATA=" + json.dumps(obj, separators=(",", ":")) + ";\n").encode()
    if hashlib.sha256(data).hexdigest() != OUTPUT:
        raise SystemExit("Bundle verification failed.")
    target = ROOT / "web" / "assets"
    path = target / "bge-zh.js"
    if path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() != OUTPUT:
        raise SystemExit("Unexpected local bge-zh.js. Keep it elsewhere before proceeding.")
    if not path.exists():
        with path.open("xb") as out:
            out.write(data)
    (target / "optional.js").write_bytes(b"window.HAS_BGE=true;\n")
    print("Verified", OUTPUT, "- reopen web/index.html")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="Read the three input files locally instead of fetching them")
    bundle(parser.parse_args().cache)
