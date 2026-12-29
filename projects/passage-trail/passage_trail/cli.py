"""Command line entry point. No writes except an explicitly requested new pin file."""
import argparse
import json
from pathlib import Path
import sys

from .core import Library, TrailError


def parser():
    ap = argparse.ArgumentParser(prog="passage-trail", description="查原文，固定摘录，在修订后复查。")
    ap.add_argument("--root", type=Path, required=True, help="只读这个目录顶层的 UTF-8 文稿")
    sub = ap.add_subparsers(dest="task", required=True)
    find = sub.add_parser("search", help="返回文件名和行号")
    find.add_argument("query")
    find.add_argument("--limit", type=int, default=5)
    mark = sub.add_parser("pin", help="固定一条证据")
    mark.add_argument("file")
    mark.add_argument("line", type=int)
    mark.add_argument("--out", type=Path, help="创建新 JSON 文件，拒绝覆盖")
    check = sub.add_parser("verify", help="复查 JSON 摘录或摘录数组")
    check.add_argument("pins", type=Path)
    check.add_argument("--strict", action="store_true", help="存在待人工复查项时退出码为 3")
    sub.add_parser("serve", help="启动只读 MCP stdio 服务，需安装 mcp 扩展")
    return ap


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    args = parser().parse_args(argv)
    try:
        library = Library(args.root)
        if args.task == "serve":
            try:
                from .server import create
            except ModuleNotFoundError:
                raise TrailError('请用当前 Python 安装扩展，运行 python -m pip install ".[mcp]"。') from None
            create(args.root).run(transport="stdio")
            return 0
        code = 0
        if args.task == "search":
            value = library.search(args.query, args.limit)
        elif args.task == "pin":
            value = library.pin(args.file, args.line)
            if args.out:
                if args.out.suffix.lower() != ".json" or ":" in args.out.name:
                    raise TrailError("只接受新建的 .json 文件。")
                with args.out.open("x", encoding="utf-8") as out:
                    json.dump(value, out, indent=2, ensure_ascii=False)
                    out.write("\n")
                value = {"saved": args.out.name, "file": args.file, "line": args.line}
        else:
            if not args.pins.is_file() or args.pins.stat().st_size > 2_000_000:
                raise TrailError("请选择 2 MB 以内的摘录文件。")
            pins = json.loads(args.pins.read_text(encoding="utf-8-sig"))
            if isinstance(pins, dict):
                pins = [pins]
            if not isinstance(pins, list) or not 1 <= len(pins) <= 50:
                raise TrailError("每次复查 1 到 50 条摘录。")
            results = [library.verify(a) for a in pins]
            count = sum(x["review"] for x in results)
            value = {"review_count": count, "results": results}
            if count and args.strict:
                code = 3
        print(json.dumps(value, ensure_ascii=False, indent=2))
        return code
    except FileExistsError:
        msg = "不覆盖已有摘录。请指定新的文件名。"
    except TrailError as e:
        msg = str(e)
    except (json.JSONDecodeError, UnicodeError, OSError, RecursionError):
        msg = "请检查文件权限、UTF-8 编码和 JSON 格式。"
    print(json.dumps({"error": msg}, ensure_ascii=False), file=sys.stderr)
    return 2
