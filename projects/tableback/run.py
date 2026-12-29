"""Local CLI and loopback preview. Select the runtime next to this script."""

from __future__ import annotations

import argparse
import hashlib
import importlib.metadata as meta
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
PY = HERE / ".venv/Scripts/python.exe"
SAMPLE = HERE / "examples/two-values.pdf"


def blocked(event, args):
    if event in {"socket.connect", "socket.sendto", "socket.getaddrinfo"}:
        raise RuntimeError("Offline operation only")


def status():
    pkgs = {}
    for k in ["pypdfium2", "pillow", "camelot-py", "lynxtsr", "onnxruntime"]:
        try:
            pkgs[k] = meta.version(k)
        except meta.PackageNotFoundError:
            pkgs[k] = None
    manifest = json.loads((HERE / "locks/weights.json").read_bytes())
    bad = []
    for f, s in manifest["files"].items():
        try:
            data = (HERE / ".weights" / f).read_bytes()
            if (
                len(data) == s["size"]
                and hashlib.sha256(data).hexdigest() == s["sha256"]
            ):
                continue
        except OSError:
            pass
        bad.append(f)
    modes = []
    if (
        Path(sys.prefix).resolve() == (HERE / ".venv").resolve()
        and pkgs["pypdfium2"]
        and pkgs["pillow"]
    ):
        if pkgs["camelot-py"]:
            modes.append("stream")
        modes.append("spacing")
        if pkgs["lynxtsr"] and pkgs["onnxruntime"] and not bad:
            modes += ["dual", "ocr"]
    return dict(
        local_runtime=Path(sys.prefix).resolve() == (HERE / ".venv").resolve(),
        python=sys.version.split()[0],
        packages=pkgs,
        engines=modes,
        missing_or_changed_weights=bad,
        auth_required=False,
        offline=True,
        fixture=SAMPLE.is_file(),
        setup=None if modes else "py -3.12 install.py",
    )


def main(args):
    if args.command == "doctor":
        return status()
    if Path(sys.prefix).resolve() != (HERE / ".venv").resolve():
        raise ValueError(
            "请先在项目内运行 py -3.12 install.py。免安装体验请打开 example.html。"
        )
    if args.command == "serve":
        import local_web

        return local_web.serve(status()["engines"], not args.no_browser)
    sys.addaudithook(blocked)
    import grid
    import trace

    if args.command == "find":
        r = trace.load_record(args.record)
        matches = trace.find(r, args.value)
        return {
            "source": r["source"],
            "count": len(matches),
            "matches": matches,
            "field": "automatic text",
        }
    data = grid.read_pdf(args.pdf)
    if args.command == "verify":
        return trace.verify(data, trace.load_record(args.record), args.source_only)
    if args.command == "preview":
        info, png = grid.preview(data, args.page)
        with args.out.open("xb") as f:
            f.write(png)
        return {**info, "file": str(args.out), "coords": "pt, left top right bottom"}
    if args.command == "extract":
        engine = args.engine or (
            "stream" if "stream" in status()["engines"] else "spacing"
        )
        record, png = trace.extract(data, args.page, args.box, engine)
        files = trace.write_extraction(args.out, record, png)
        return {
            "source": record["source"],
            "engine": engine,
            "output": str(args.out),
            "files": files,
            "cells": len(record["cells"]),
            "conflicts": [c["id"] for c in record["cells"] if c.get("conflict")],
        }
    raise ValueError("Unknown command")


class Usage(Exception):
    pass


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise Usage(message)


def parser():
    p = Parser(
        prog="tableback",
        description="PDF table → original crop, cells and reviewable evidence. Offline.",
    )
    p.add_argument("--json", action="store_true", help="one result envelope on stdout")
    subs = p.add_subparsers(dest="command", required=True)
    subs.add_parser("doctor", help="check packages, weight hashes and offline fixture")
    serve = subs.add_parser(
        "serve", help="interactive single-user loopback tool; Ctrl+C to stop"
    )
    serve.add_argument(
        "--no-browser", action="store_true", help="print the session link instead"
    )
    for cmd, help in [
        ("preview", "render a physical page to PNG"),
        ("extract", "extract one table to a new directory"),
    ]:
        s = subs.add_parser(cmd, help=help)
        s.add_argument("pdf", type=Path)
        s.add_argument(
            "--page", required=True, type=int, help="physical page, starting at 1"
        )
        s.add_argument(
            "--out",
            required=True,
            type=Path,
            help="new PNG" if cmd == "preview" else "new output directory",
        )
        if cmd == "extract":
            s.add_argument(
                "--box",
                type=float,
                nargs=4,
                metavar=("LEFT", "TOP", "RIGHT", "BOTTOM"),
                required=True,
                help="points from the top left, including headers",
            )
            s.add_argument(
                "--engine",
                choices=("stream", "spacing", "dual", "ocr"),
                help="Camelot text, simple gaps, LynxTSR + comparison, or pixels only",
            )
    q = subs.add_parser(
        "find", help="find every matching original cell, including duplicates"
    )
    q.add_argument("record", type=Path)
    q.add_argument("--value", required=True)
    v = subs.add_parser(
        "verify", help="replay the PDF and check automatic fields and label references"
    )
    v.add_argument("pdf", type=Path)
    v.add_argument("record", type=Path)
    v.add_argument(
        "--source-only",
        action="store_true",
        help="check only file identity and crop pixels",
    )
    return p


def entry():
    if PY.is_file() and Path(sys.prefix).resolve() != (HERE / ".venv").resolve():
        return subprocess.call(
            [str(PY), "-I", "-B", "-X", "utf8", str(HERE / "run.py"), *sys.argv[1:]]
        )
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(HERE))
    for k, v in {
        "HF_HUB_OFFLINE": "1",
        "HF_HUB_DISABLE_TELEMETRY": "1",
        "DO_NOT_TRACK": "1",
        "OMP_NUM_THREADS": "2",
        "OPENBLAS_NUM_THREADS": "1",
        "MKL_NUM_THREADS": "1",
        "NUMEXPR_NUM_THREADS": "1",
        "OPENCV_OPENCL_RUNTIME": "disabled",
        "CUDA_VISIBLE_DEVICES": "-1",
    }.items():
        os.environ[k] = v
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf8")
    try:
        args = parser().parse_args()
        with tempfile.TemporaryDirectory(dir=HERE, prefix=".session-") as dest:
            tempfile.tempdir = dest
            for k in (
                "HF_HOME",
                "XDG_CACHE_HOME",
                "TMP",
                "TMPDIR",
                "TEMP",
                "OPENCV_TEMP_PATH",
            ):
                os.environ[k] = dest
            result = main(args)
        if args.command != "serve" or args.json:
            print(
                json.dumps(
                    {"ok": True, "data": result},
                    ensure_ascii=False,
                    indent=None if args.json else 2,
                )
            )
        return 0
    except KeyboardInterrupt:
        return 130
    except Exception as e:
        if isinstance(e, FileExistsError):
            msg = "输出位置已存在，请另选新位置。"
        elif isinstance(e, ImportError):
            msg = "缺少依赖，请在项目内运行 py -3.12 install.py。"
        elif isinstance(e, FileNotFoundError):
            msg = "请检查输入文件或输出父目录是否存在。"
        elif isinstance(e, PermissionError):
            msg = "当前账户无法读写此位置。请检查文件或独立环境。"
        elif isinstance(e, (ValueError, Usage)):
            msg = str(e)[:260]
        else:
            msg = "处理失败，请核对文件、页码、选区和环境。"
        if "--json" in sys.argv:
            print(
                json.dumps(
                    {"ok": False, "error": {"type": type(e).__name__, "message": msg}},
                    ensure_ascii=False,
                )
            )
        else:
            print(f"{type(e).__name__}  {msg}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(entry())
