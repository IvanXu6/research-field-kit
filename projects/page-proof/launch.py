"""Entrypoint helpers. No path outside this checkout is assumed."""

from __future__ import annotations
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent
WORK = ROOT / ".work"
VERSION = (ROOT / "VERSION").read_text(encoding="ascii").strip()


def local():
    sys.dont_write_bytecode = True
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf8", errors="replace")
    target = ROOT / ".venv"
    executable = target / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if executable.is_file() and Path(sys.prefix).resolve() != target.resolve():
        raise SystemExit(
            subprocess.call(
                [str(executable), "-I", "-B", "-X", "utf8", str(ROOT / "run.py"), *sys.argv[1:]]
            )
        )
    WORK.mkdir(exist_ok=True)
    tempfile.tempdir = str(WORK)
    os.environ.update(
        TEMP=str(WORK),
        TMP=str(WORK),
        TMPDIR=str(WORK),
        XDG_CACHE_HOME=str(WORK),
        PYTHONDONTWRITEBYTECODE="1",
        HF_HUB_OFFLINE="1",
        HF_HUB_DISABLE_TELEMETRY="1",
        DO_NOT_TRACK="1",
        CUDA_VISIBLE_DEVICES="-1",
        OMP_NUM_THREADS="3",
        MKL_NUM_THREADS="2",
        OPENBLAS_NUM_THREADS="1",
        OPENCV_OPENCL_RUNTIME="disabled",
        TOKENIZERS_PARALLELISM="false",
    )


def sha(path):
    with Path(path).open("rb") as src:
        return hashlib.file_digest(src, "sha256").hexdigest()


def assets(profile="full"):
    config = json.loads((ROOT / "dependencies.json").read_bytes())
    for key in config["profiles"][profile]["assets"]:
        f = ROOT / "assets" / key
        if not f.is_file() or sha(f) != config["assets"][key]["sha256"]:
            raise ValueError(f"缺少已校验的 {key}。请在项目目录运行 python install.py {profile}。")


def output(path, raw):
    """Never overwrite a prior choice, including a file created during the run."""
    with Path(path).open("xb") as out:
        out.write(raw)


def emit(value):
    print(json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")), flush=True)


def failure(exc):
    if isinstance(exc, ImportError):
        message = "运行依赖不完整。请在项目目录按 README 安装所需版本。"
    elif isinstance(exc, FileExistsError):
        message = "输出文件已存在。请指定新文件名。"
    elif isinstance(exc, OSError):
        message = "本机无法读写文件。请检查目录、文件名和剩余空间。"
    elif isinstance(exc, (ValueError, RuntimeError)):
        message = str(exc)
    else:
        message = "处理失败。请检查文件是否有效。"
    print(
        json.dumps({"error": message, "type": type(exc).__name__}, ensure_ascii=False),
        file=sys.stderr,
    )
    return 2
