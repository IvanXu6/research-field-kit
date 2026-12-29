"""Align a physical plane in two photos or replay marks on a clean target image."""

from __future__ import annotations
import argparse
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from launch import local, emit, failure, VERSION, output, sha


def parse():
    p = argparse.ArgumentParser(description="隔空画 · 同一平面，两张照片")
    p.add_argument("--version", action="version", version=VERSION)
    sub = p.add_subparsers(dest="action", required=True)
    for name, label in [("pair", "匹配两张照片"), ("render", "将 JSON 记录画回第二张原图")]:
        op = sub.add_parser(name, help=label)
        op.add_argument("left", type=Path)
        op.add_argument("right", type=Path)
        if name == "pair":
            op.add_argument("--method", choices=["sift", "xfeat"], default="sift")
            op.add_argument("--point", nargs=2, type=float, metavar=("X", "Y"))
            op.add_argument("--out", type=Path, help="另存定位 JSON")
            op.add_argument("--html", type=Path, help="导出可离线打开的双图工作台")
        else:
            op.add_argument("--record", type=Path, required=True)
            op.add_argument("--png", type=Path, required=True)
    return p.parse_args()


def main():
    local()
    args = parse()
    dests = [getattr(args, k) for k in ("png", "out", "html") if getattr(args, k, None)]
    if len(set(f.resolve() for f in dests)) != len(dests):
        raise ValueError("输出文件名应当各不相同。")
    for dest in dests:
        if dest.exists():
            raise FileExistsError()
        if not dest.parent.is_dir():
            raise ValueError("请先创建输出目录。")
    from pair import read_pair, standalone
    from matching import match, locate

    images, meta = read_pair(args.left, args.right)
    if args.action == "render":
        from mark import render

        data, stats = render(images[1], args.record, meta)
        output(args.png, data)
        emit(dict(**stats, png_sha256=sha(args.png)))
        return 0
    record = {**meta, **match(images, args.method)}
    ok = record["matrix"] is not None
    if args.point and ok:
        target = locate(record, args.point)
        record["tracks"] = [[target["point"]]]
    else:
        target = {}
    html = standalone(images, record) if args.html else None
    if args.out:
        output(
            args.out,
            json.dumps(record, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode(
                "utf8"
            ),
        )
    if args.html:
        output(args.html, html)
    summary = {
        k: v for k, v in record.items() if k not in ("matches", "boundary", "tracks", "anchors")
    }
    emit(dict(**summary, located=ok, **target))
    return 0 if ok else 3


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
    except Exception as exc:
        sys.exit(failure(exc))
