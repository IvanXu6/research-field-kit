"""Set up this checkout only. The tools themselves never initiate downloads."""

from __future__ import annotations
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import venv

ROOT = Path(__file__).resolve().parent
VENV = ROOT / ".venv"
BIN = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
LOCK = json.loads((ROOT / "dependencies.json").read_bytes())


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verified(path, item):
    return path.is_file() and path.stat().st_size == item["size"] and digest(path) == item["sha256"]


def acquire(dest, item, source=None):
    """Write only a complete, digest-checked object under the project root."""
    if verified(dest, item):
        return
    if dest.exists():
        raise ValueError(f"文件与公开版本不符，已保留原文件。请先检查 {dest.name}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    print("  ", dest.name, f"({item['size'] / 1_000_000:.1f} MB)", flush=True)
    with tempfile.TemporaryDirectory(dir=dest.parent, prefix=".fetch-") as d:
        part = Path(d) / "partial"
        if source:
            if not verified(source, item):
                raise ValueError(f"离线缓存缺少匹配文件 {dest.name}")
            shutil.copyfile(source, part)
        else:
            for attempt in range(3):
                try:
                    url = item["url"]
                    if not url.startswith("https://"):
                        raise ValueError("依赖来源需使用 HTTPS。")
                    request = urllib.request.Request(
                        url, headers={"User-Agent": "local-artifact-installer/1.0"}
                    )
                    with (
                        urllib.request.urlopen(request, timeout=60) as response,
                        part.open("wb") as out,
                    ):
                        if not response.geturl().startswith("https://"):
                            raise ValueError("依赖来源未通过 HTTPS 检查。")
                        while chunk := response.read(512 * 1024):
                            out.write(chunk)
                            if out.tell() > item["size"]:
                                raise ValueError("下载大小不符。")
                    if not verified(part, item):
                        raise ValueError("文件校验失败。")
                    break
                except (OSError, ValueError) as exc:
                    if attempt == 2:
                        raise RuntimeError(
                            f"未能获取 {dest.name} ({type(exc).__name__})。可重试或指定 --offline。"
                        ) from None
                    time.sleep(attempt + 1)
        if not verified(part, item):
            raise ValueError(f"{dest.name} 校验失败。")
        part.replace(dest)


def install(args):
    if (
        sys.version_info[:2] != (3, 12)
        or sys.platform != "win32"
        or platform.machine().lower() not in ("amd64", "x86_64")
    ):
        raise RuntimeError(
            "此版安装锁针对 Windows x64 CPython 3.12。其他平台可以自行用 requirements.txt 配置虚拟环境。"
        )
    profile = LOCK["profiles"][args.profile]
    if args.offline and not args.offline.is_dir():
        raise RuntimeError("找不到指定的离线缓存。")
    cache = ROOT / ".downloads"
    for file in profile["wheels"]:
        dest = cache / file
        acquire(dest, LOCK["wheels"][file], (args.offline / file) if args.offline else None)
    for key in profile["assets"]:
        meta = LOCK["assets"][key]
        # Cache keys are public digests, so different projects can share an offline mirror.
        stored = cache / meta["sha256"]
        acquire(stored, meta, (args.offline / meta["sha256"]) if args.offline else None)
        if not args.cache_only:
            acquire(ROOT / "assets" / key, meta, stored)
    if args.cache_only:
        print("已核验所需文件，缓存位于 .downloads。")
        return
    if VENV.exists() and not (VENV / "pyvenv.cfg").is_file():
        raise ValueError("已有 .venv 目录不是虚拟环境，请换到新目录。")
    if not BIN.is_file():
        print("正在创建项目自己的 .venv", flush=True)
        venv.EnvBuilder(with_pip=True).create(VENV)
    # No source builds, external indexes or dependency resolution against the user's site.
    cmd = [
        str(BIN),
        "-I",
        "-B",
        "-m",
        "pip",
        "--isolated",
        "install",
        "--disable-pip-version-check",
        "--no-cache-dir",
        "--only-binary=:all:",
        "--no-index",
        "--find-links",
        str(cache),
        "--require-hashes",
        "--no-compile",
        "-r",
        str(ROOT / ("requirements-" + args.profile + ".lock")),
    ]
    subprocess.run(cmd, check=True)
    subprocess.run([str(BIN), "-I", "-B", "-m", "pip", "--isolated", "check"], check=True)
    print(f"已安装 {args.profile}。运行 python run.py --help 查看入口。")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="只准备本目录的环境，核验固定版本的公开文件。")
    ap.add_argument("profile", choices=sorted(LOCK["profiles"]), nargs="?", default="full")
    ap.add_argument("--offline", type=Path, help="指定另一台机器准备好的 .downloads，禁止联网")
    ap.add_argument("--cache-only", action="store_true", help="只下载并验证，供离线机器使用")
    try:
        install(ap.parse_args())
    except (OSError, RuntimeError, ValueError, subprocess.CalledProcessError) as exc:
        print(f"安装未完成。{exc}", file=sys.stderr)
        sys.exit(2)
