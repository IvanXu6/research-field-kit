"""Prepare a local Windows runtime. Installation is separate from all PDF operations."""

import argparse
import hashlib
import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import venv
from pathlib import Path

BASE = Path(__file__).resolve().parent
ENV = BASE / ".venv"
EXE = ENV / "Scripts/python.exe"
MODELS = BASE / ".weights"
LOCKS = BASE / "locks"


def matches(path, entry):
    return (
        path.is_file()
        and path.stat().st_size == entry["size"]
        and hashlib.sha256(path.read_bytes()).hexdigest() == entry["sha256"]
    )


def weights(source):
    cfg = json.loads((LOCKS / "weights.json").read_bytes())
    url = f"https://huggingface.co/{cfg['repository']}/resolve/{cfg['revision']}/"
    MODELS.mkdir(exist_ok=True)
    for name, meta in cfg["files"].items():
        target = MODELS / name
        if matches(target, meta):
            continue
        print("Checking", name, flush=True)
        with tempfile.TemporaryDirectory(dir=MODELS) as d:
            staged = Path(d) / name
            if source:
                shutil.copyfile(source / name, staged)
            else:
                with (
                    urllib.request.urlopen(url + name, timeout=120) as f,
                    staged.open("xb") as out,
                ):
                    shutil.copyfileobj(f, out)
            if not matches(staged, meta):
                raise ValueError("权重长度或 SHA-256 不符，已停止安装。" + name)
            staged.replace(target)


def main():
    p = argparse.ArgumentParser(
        description="安装到当前项目的 .venv，已有的相同环境可增装组件。"
    )
    p.add_argument(
        "--profile",
        choices=["lite", "stream", "vision"],
        default="stream",
        help="lite 仅文字间距；stream 加 Camelot；vision 另装本地图像模型",
    )
    p.add_argument("--wheels", type=Path, help="离线 wheel 目录，提供后 pip 不访问网络")
    p.add_argument("--weights", type=Path, help="本机已有的 9 个模型文件所在目录")
    p.add_argument(
        "--sample-builder", action="store_true", help="另装用于重建合成样例的 ReportLab"
    )
    a = p.parse_args()
    if (
        os.name != "nt"
        or sys.version_info[:2] != (3, 12)
        or platform.machine().lower() not in ("amd64", "x86_64")
        or sys.maxsize <= 2**32
    ):
        p.error(
            "请用 64 位 Windows 的 CPython 3.12 x64。其他平台可直接试用 HTML 样例。"
        )
    if a.profile == "vision" and a.wheels and not a.weights:
        p.error("离线安装 vision 同时需要 --wheels 和 --weights。")
    if a.weights and a.profile != "vision":
        p.error("只有 vision 需要提供 --weights。")
    if a.wheels and not a.wheels.is_dir():
        p.error("请检查离线 wheel 目录。")
    if a.weights and not a.weights.is_dir():
        p.error("请检查离线模型目录。")
    with tempfile.TemporaryDirectory(dir=BASE, prefix=".setup-") as local:
        for k in ("TMPDIR", "TEMP", "TMP", "XDG_CACHE_HOME", "PIP_CACHE_DIR"):
            os.environ[k] = local
        os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
        tempfile.tempdir = local
        if not EXE.is_file():
            venv.EnvBuilder(with_pip=True).create(ENV)
        subprocess.run(
            [
                str(EXE),
                "-I",
                "-B",
                "-c",
                "import sys;assert sys.version_info[:2]==(3,12)",
            ],
            check=True,
        )
        cmd = [
            str(EXE),
            "-I",
            "-B",
            "-m",
            "pip",
            "--isolated",
            "--disable-pip-version-check",
            "--no-cache-dir",
        ]
        registry = (
            ["--no-index", "--find-links", str(a.wheels.resolve())]
            if a.wheels
            else ["--index-url", "https://pypi.org/simple"]
        )
        req = ["-r", str(LOCKS / (a.profile + ".txt"))]
        if a.sample_builder:
            req += ["-r", str(LOCKS / "sample.txt")]
        subprocess.run(
            cmd
            + [
                "install",
                "--no-compile",
                "--only-binary=:all:",
                "--require-hashes",
                *registry,
                *req,
            ],
            check=True,
        )
        subprocess.run(cmd + ["check"], check=True)
        if a.profile == "vision":
            weights(a.weights)
    print("Ready. Use python run.py --json doctor, or open start.cmd.")


if __name__ == "__main__":
    main()
