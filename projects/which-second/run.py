"""Find an event, select an interval, or extract an evidence clip locally."""

from __future__ import annotations
import argparse
import json
import math
from pathlib import Path
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from launch import VERSION, WORK, assets, emit, failure, local, output, sha


def parser():
    root = argparse.ArgumentParser(description="哪一秒 · 本机录屏检索与剪辑")
    root.add_argument("--version", action="version", version=VERSION)
    commands = root.add_subparsers(dest="action", required=True)
    browse = commands.add_parser("serve", help="打开完整浏览器工作台")
    browse.add_argument("--no-browser", action="store_true", help="仅打印本机入口")
    search = commands.add_parser("find", help="根据画面和问题查找最多三段候选")
    search.add_argument("video", type=Path)
    search.add_argument("-q", "--question", required=True)
    search.add_argument(
        "--mode",
        default="auto",
        choices=("auto", "change", "return", "undo", "save", "open", "error", "remove", "find"),
    )
    search.add_argument(
        "--method",
        default="hybrid",
        choices=("hybrid", "rules"),
        help="rules 仍使用 OCR，不做向量匹配",
    )
    search.add_argument("--out", type=Path, help="另存完整候选 JSON")
    cut = commands.add_parser("cut", help="手动选时或按照已有记录导出无声 MP4")
    cut.add_argument("video", type=Path)
    cut.add_argument("--start", type=float, help="以秒指定开始时刻")
    cut.add_argument("--end", type=float, help="以秒指定结束时刻")
    cut.add_argument("--selection", type=Path, help="浏览器导出的时间记录，或 find 的建议文件")
    cut.add_argument("--pick", type=int, choices=(1, 2, 3), help="从 find 建议中明确选一个")
    cut.add_argument("--out", type=Path, required=True, help="新的 .mp4 文件名")
    cut.add_argument("--record", type=Path, help="另存证据 JSON")
    verify = commands.add_parser("verify", help="核实源文件和片段的内容校验值")
    verify.add_argument("video", type=Path)
    verify.add_argument("clip", type=Path)
    verify.add_argument("record", type=Path)
    return root


def new_file(p, suffix):
    if p is None:
        return
    if p.suffix.lower() != suffix:
        raise ValueError("请使用 " + suffix + " 扩展名。")
    if not p.parent.is_dir():
        raise ValueError("请先创建输出目录。")
    if p.exists():
        raise FileExistsError(p.name)


def save_json(dest, data):
    if dest:
        output(
            dest,
            (json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2) + "\n").encode("utf8"),
        )


def load_note(p):
    if p.stat().st_size > 4 * 1024 * 1024:
        raise ValueError("记录超过 4 MiB。")
    try:
        note = json.loads(p.read_text("utf-8-sig"))
        if not isinstance(note, dict):
            raise ValueError
    except (UnicodeError, ValueError):
        raise ValueError("无法读取记录。请使用本工具保存的 JSON。") from None
    return note


def select_times(args, identity):
    start, end = args.start, args.end
    if (start is None) != (end is None):
        raise ValueError("需要同时指定 --start 和 --end。")
    if not args.selection:
        if args.pick is not None or start is None:
            raise ValueError("请选择时间区间，或传入 --selection。")
        return start, end, None, None
    note = load_note(args.selection)
    try:
        if note.get("schema") == "which-second/1":
            if not args.pick:
                raise ValueError("请先看完候选，用 --pick 选择其中一条。")
            source = note["media"]
            suggestion = note["candidates"][args.pick - 1]
            interval = suggestion
        elif note.get("schema") == "which-second/record/1":
            if args.pick is not None:
                raise ValueError("手选记录不需要 --pick。")
            source = note["source"]
            suggestion = note.get("suggestion")
            interval = note["interval"]
        else:
            raise ValueError("不支持这种记录。")
        if source["sha256"] != identity:
            raise ValueError("原片和记录中的文件不同，请核对来源。")
        if start is None:
            start, end = float(interval["start"]), float(interval["end"])
        return start, end, note, suggestion
    except (KeyError, IndexError, TypeError):
        raise ValueError("选定的候选或时间区间不存在。") from None


def find(args):
    from footage import UserError
    from index_video import observe
    from locate import Locator
    from perception import Granite
    from proof import answers

    new_file(args.out, ".json")
    if not 1 <= len(args.question.strip()) <= 280:
        raise UserError("问题长度应在 1 至 280 个字符之间。")
    with tempfile.TemporaryDirectory(dir=WORK, prefix="query-") as d:
        data = observe(args.video, d)
        idx = Locator(data, Granite() if args.method == "hybrid" else None)
        response = answers(idx, args.question.strip(), args.mode, args.method)
        response["version"] = VERSION
        response["engines"] = ["PP-OCRv6 small"] + (
            ["Granite 97M multilingual R2"] if args.method == "hybrid" else []
        )
        response["review"] = "候选时间只说明哪里值得回看。先核对字段和值，再决定截取范围。"
        if sha(args.video) != response["media"]["sha256"]:
            raise UserError("原片在处理时发生变化，请重试。")
    save_json(args.out, response)
    return response


def cut(args):
    from footage import describe, export

    new_file(args.out, ".mp4")
    new_file(args.record, ".json")
    info = describe(args.video)
    identity = sha(args.video)
    start, end, note, suggestion = select_times(args, identity)
    if not math.isfinite(start) or not math.isfinite(end):
        raise ValueError("时间需要是有限秒数。")
    required = (note or {}).get("displayed") or (suggestion or {}).get("trace") or []
    try:
        complete = all(start <= float(item["at"]) < end for item in required) if required else None
    except (KeyError, TypeError, ValueError):
        raise ValueError("核对时刻格式无效。") from None
    with tempfile.TemporaryDirectory(dir=WORK, prefix="clip-") as d:
        tmp = Path(d) / "out.mp4"
        clip = export(args.video, info, start, end, tmp)
        if sha(args.video) != identity:
            raise ValueError("原片在裁剪时发生变化，请重试。")
        record = dict(
            schema="which-second/record/1",
            version=VERSION,
            source={**info, "sha256": identity},
            method=(note or {}).get("method", "manual"),
            question=(note or {}).get("question"),
            suggestion=suggestion,
            manual=(note or {}).get("manual", []),
            interval=dict(start=start, end=end),
            contains_all_steps=complete,
            clip=clip,
            adjusted=bool(args.selection and args.start is not None),
            review="这里只核实文件校验值和选段时间，内容及操作结果需要看原片确认。",
        )
        if note and "displayed" in note:
            record["displayed"] = note["displayed"]
        if note and "selection" in note:
            record["selection"] = note["selection"]
        import shutil

        with args.out.open("xb") as out, tmp.open("rb") as src:
            shutil.copyfileobj(src, out)
        save_json(args.record, record)
    return record


def main():
    local()
    args = parser().parse_args()
    if args.action == "verify":
        rec = load_note(args.record)
        if rec.get("schema") != "which-second/record/1" or not rec.get("clip"):
            raise ValueError("请使用带有片段摘要的导出记录。")
        valid = rec["source"]["sha256"] == sha(args.video) and rec["clip"]["sha256"] == sha(
            args.clip
        )
        emit({"files_match": valid, "content_reviewed": False})
        return 0 if valid else 3
    if args.action in ("serve", "find"):
        assets()
    if args.action == "serve":
        from screen_server import serve

        print("正在本机读取示例录像。首次启动时请稍候。", flush=True)
        serve(not args.no_browser)
    else:
        emit(find(args) if args.action == "find" else cut(args))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
    except Exception as exc:
        sys.exit(failure(exc))
