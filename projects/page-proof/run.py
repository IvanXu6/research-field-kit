"""Local CLI for page retrieval, excerpt selection, and replay."""

from __future__ import annotations
import argparse
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from launch import local, output, emit, failure, VERSION


def options():
    p = argparse.ArgumentParser(description="查原页 · 从 PDF 提取带页码的原文")
    p.add_argument("--version", action="version", version=VERSION)
    sub = p.add_subparsers(dest="command", required=True)
    web = sub.add_parser("serve", help="启动临时本地工作台")
    web.add_argument("--no-browser", action="store_true")
    for name, label in [
        ("find", "检索原文"),
        ("page", "按物理页码导出原图和文字行"),
        ("add", "往记录里补入原文"),
        ("verify", "用原件重读摘录与标记"),
    ]:
        op = sub.add_parser(name, help=label)
        op.add_argument("pdf", type=Path)
        if name == "find":
            op.add_argument("-q", "--question", required=True)
            op.add_argument("--mode", choices=["keyword", "semantic"], default="keyword")
            op.add_argument("--no-hints", action="store_true")
        if name in ("add", "verify"):
            op.add_argument("--record", type=Path, required=True)
        if name in ("page", "add"):
            op.add_argument("--page", type=int, required=True)
        if name == "add":
            which = op.add_mutually_exclusive_group(required=True)
            which.add_argument("--contains", help="页内原词。重复出现时改用行号")
            which.add_argument(
                "--lines", nargs=2, type=int, metavar=("START", "END"), help="起止行号，均包含"
            )
        if name != "verify":
            op.add_argument("--out", type=Path, required=name == "add", help="另存 JSON")
        op.add_argument("--png", type=Path, help="带标记的整页 PNG")
    return p.parse_args()


def validate_destinations(args):
    files = [f for f in (getattr(args, "out", None), args.png) if f is not None]
    if len(set(f.resolve() for f in files)) < len(files):
        raise ValueError("JSON 和 PNG 请使用不同文件名。")
    for f in files:
        if f.exists():
            raise FileExistsError()
        if not f.parent.is_dir():
            raise ValueError("请先创建导出目录。")


def selected_lines(page, phrase, span):
    from retrieval import clean

    if phrase is not None:
        needle = clean(phrase).casefold()
        if not needle:
            raise ValueError("请输入非空原词。")
        # Track character-to-line coordinates so multi-line quotations are checkable.
        parts = [clean(z.text).casefold() for z in page.lines]
        joined = " ".join(parts)
        begin = joined.find(needle)
        if begin < 0:
            raise ValueError("这一页没有这段原词。可用 page 命令查看识别出的原文。")
        if joined.find(needle, begin + 1) >= 0:
            raise ValueError("原词不唯一。请增加上下文或使用 --lines 起止行号。")
        indices = []
        pos = 0
        for i, text in enumerate(parts, 1):
            if pos < begin + len(needle) and pos + len(text) > begin:
                indices.append(i)
            pos += len(text) + 1
        if not indices:
            raise ValueError("这段文字无法映射到单独的行。")
        a, b = indices[0], indices[-1]
    else:
        a, b = span
    if not 1 <= a <= b <= len(page.lines):
        raise ValueError("行号超出这一页的文字范围。")
    if b - a >= 40:
        raise ValueError("每次最多补入 40 行。")
    return a, b


def read_record(f):
    if f.stat().st_size > 8 * 1024 * 1024:
        raise ValueError("记录过大，请检查 JSON 文件。")
    try:
        return json.loads(f.read_bytes())
    except (ValueError, UnicodeError) as exc:
        raise ValueError("无法读取记录，请使用导出的 JSON。") from exc


def work(reader, args):
    from evidence import mark
    from page_notes import words, reopen

    command = args.command
    if command in ("page", "add") and not 1 <= args.page <= reader.n:
        raise ValueError("页码超出当前 PDF 的范围。")
    if command == "page":
        data = words(reader, args.page)
        for i, line in enumerate(data["lines"], 1):
            line["number"] = i
        data.update(source=reader.meta(), schema="page-lines/1")
        return data, args.page, []
    if command == "find":
        data = reader.ask(
            args.question, {"keyword": "fast", "semantic": "text"}[args.mode], not args.no_hints
        )
        top = data["candidates"][0]
        return data, top["page"], top["marks"]
    record = read_record(args.record)
    if isinstance(record, dict) and record.get("schema") == "page-draft/1":
        if command != "verify":
            raise ValueError("手抄记录请用 verify 核对。")
        if record.get("sha256") != reader.fingerprint:
            raise ValueError("当前 PDF 与抄录时的版本不同。")
        n, phrase = record.get("page"), record.get("quote")
        if type(n) != int or not 1 <= n <= reader.n or type(phrase) != str:
            raise ValueError("请检查手抄页码和内容。")
        from backend import read_page

        page = read_page(reader.doc, n - 1)
        a, b = selected_lines(page, phrase, None)
        marks = mark(page, range(a - 1, b))
        return (
            {
                "schema": "page-checked/1",
                "source": reader.meta(),
                "page": n,
                "start": a,
                "end": b,
                "literal_found": True,
                "quote": "\n".join(x.text for x in page.lines[a - 1 : b]),
                "marks": marks,
            },
            n,
            marks,
        )
    value = reopen(reader, record)
    manual = value["manual_excerpts"]
    if command == "add":
        page = reader.idx.pages[args.page - 1]
        a, b = selected_lines(page, args.contains, args.lines)
        note = dict(
            page=args.page,
            start=a,
            end=b,
            quote="\n".join(x.text for x in page.lines[a - 1 : b]),
            marks=mark(page, range(a - 1, b)),
            origin="reader",
        )
        if note not in manual:
            manual.append(note)
        # Preserve original candidates, method, timings and user selections.
        record.update(
            manual_excerpts=manual, visible_page=args.page, focus_excerpt=manual.index(note)
        )
        reopen(reader, record)
        return record, args.page, note["marks"]
    current = (
        manual[value["focus_excerpt"]]
        if "focus_excerpt" in value
        else next(x for x in value["candidates"] if x["page"] == value["selected_page"])
    )
    return (
        dict(
            schema="page-replay/1",
            source=value["source"],
            excerpts_match=True,
            question=value["question"],
            selected_page=value["selected_page"],
            manual_excerpts=manual,
            candidate_pages=[x["page"] for x in value["candidates"]],
            ranking_recomputed=False,
        ),
        current["page"],
        current["marks"],
    )


def main():
    local()
    args = options()
    if args.command == "serve":
        from server import serve

        serve(not args.no_browser)
        return 0
    validate_destinations(args)
    from desk import Reader, Engines, from_path
    from backend import raster

    reader = Reader(Engines(), from_path(args.pdf), args.pdf.name)
    try:
        data, n, marks = work(reader, args)
        raw = json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2).encode("utf8")
        if args.png:
            output(args.png, raster(reader.doc, n - 1, 1800, marks))
        if getattr(args, "out", None):
            output(args.out, raw)
        emit(data)
        return 0
    finally:
        reader.close()


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
    except Exception as exc:
        sys.exit(failure(exc))
