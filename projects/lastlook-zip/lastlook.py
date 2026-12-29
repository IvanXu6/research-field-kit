"""Compare ZIP versions to an independently held record, without extraction."""
from __future__ import annotations

import argparse
from html import escape
import json
from pathlib import Path
import re
import sys

from archive import MAX_ENTRIES, MAX_ZIP, Problem, Snapshot, compare, digest, path_key, previews

VERSION = "0.1.0"
ROOT = Path(__file__).resolve().parent


def page(report: dict, views: dict, demo: dict | None = None) -> str:
    payload = json.dumps({"report": report, "views": views, "demo": demo},
                         ensure_ascii=True, separators=(",", ":"))
    payload = payload.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    html = (ROOT / "review.html.in").read_text(encoding="utf-8")
    return html.replace("%%TITLE%%", escape("LastLook 过目")).replace("%%DATA%%", payload)


def write_new(file: Path, text: str) -> None:
    with file.open("x", encoding="utf-8", newline="\n") as stream:
        stream.write(text)


def unique_fields(pairs):
    if len(pairs) != len(dict(pairs)):
        raise Problem("记录或变更范围中有重复字段。")
    return dict(pairs)


def load_json(p: Path) -> dict:
    if not p.is_file():
        raise Problem("请选择已有的 JSON 文件。")
    with p.open("rb") as stream:
        raw = stream.read(1048577)
    if len(raw) > 1048576:
        raise Problem("JSON 文件超过 1 MiB。")
    data = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=unique_fields)
    if not isinstance(data, dict):
        raise Problem("需要 JSON 对象。")
    return data


def inventory(snap: Snapshot) -> dict:
    return {name: digest(data) for name, data in sorted(snap.files.items())}


def reference(snap: Snapshot, with_files=False) -> dict:
    if snap.manifest()["errors"]:
        raise Problem("包内校验清单有误，请核对原版。")
    record = {"format": "lastlook-reference/1", "sha256": snap.sha, "bytes": snap.size,
              "identity_verified": False}
    if with_files:
        record["members"] = inventory(snap)
    return record


def valid_digest(value) -> bool:
    return isinstance(value, str) and bool(re.fullmatch("[0-9a-f]{64}", value))


def check(target: Snapshot, record: dict) -> dict:
    """A matching SHA-256 binds a byte version. It cannot identify a person."""
    fmt = record.get("format")
    if (fmt not in ("lastlook-reference/1", "lastlook-check/1") or
            record.get("mode") == "simulation" or
            (fmt == "lastlook-check/1" and
             (record.get("mode") != "local" or record.get("result") != "byte_match")) or
            not valid_digest(record.get("sha256")) or
            type(record.get("bytes")) is not int or not 0 < record["bytes"] <= MAX_ZIP):
        raise Problem("请选择自己保存的原版记录，演示记录不适用。")
    match = (record["sha256"], record["bytes"]) == (target.sha, target.size)
    details = None
    if "members" in record:
        old = record["members"]
        if not isinstance(old, dict) or not 1 <= len(old) <= MAX_ENTRIES:
            raise Problem("逐文件记录无效。")
        keys = {path_key(name) for name in old}
        if len(keys) != len(old) or not all(map(valid_digest, old.values())):
            raise Problem("记录存在重名文件或摘要无效。")
        new = inventory(target)
        details = {"added": sorted(new.keys() - old.keys()),
                   "removed": sorted(old.keys() - new.keys()),
                   "changed": sorted(p for p in old.keys() & new.keys() if old[p] != new[p])}
        if match and any(details.values()):
            raise Problem("记录中的整包摘要和逐文件摘要互相矛盾。")
    manifest = target.manifest()
    if not match and details is not None and not any(details.values()):
        reason = "same_files_different_zip"
    elif not match:
        reason = "different_version"
    elif manifest["errors"]:
        reason = "manifest_error"
    else:
        reason = "same_version"
    return {"format": "lastlook-inspection/1", "state": "match" if reason == "same_version" else "blocked",
            "reason": reason, "byte_match": match, "identity_verified": False,
            "expected_sha256": record["sha256"], "observed_sha256": target.sha,
            "manifest": manifest, "diff": details}


def parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--version", action="version", version=VERSION)
    cmds = p.add_subparsers(dest="command", required=True)
    save = cmds.add_parser("record", help="save a reference for the version you selected")
    save.add_argument("zip", type=Path)
    save.add_argument("--out", type=Path, required=True)
    save.add_argument("--inventory", action="store_true", help="include member paths and digests")
    test = cmds.add_parser("check", help="check the selected ZIP against an independent record")
    test.add_argument("zip", type=Path)
    test.add_argument("--ref", type=Path, required=True)
    test.add_argument("--out", type=Path, help="write a new JSON result")
    view = cmds.add_parser("compare", help="describe changes for a human, without approval")
    view.add_argument("zip", type=Path)
    view.add_argument("--base", type=Path)
    view.add_argument("--scope", type=Path, help="exact expected sets of added/changed/removed paths")
    view.add_argument("--html", type=Path, help="new offline report containing text excerpts")
    view.add_argument("--out", type=Path, help="new full JSON report with member paths")
    return p


def run(args: argparse.Namespace) -> dict:
    target = Snapshot.load(args.zip)
    if args.command == "record":
        record = reference(target, args.inventory)
        text = json.dumps(record, ensure_ascii=False, indent=2) + "\n"
        if len(text.encode("utf-8")) > 1048576:
            raise Problem("逐文件记录超过 1 MiB，请省略 --inventory。")
        write_new(args.out, text)
        return {"state": "recorded", "sha256": target.sha, "inventory": args.inventory,
                "identity_verified": False}
    if args.command == "check":
        report = check(target, load_json(args.ref))
        if args.out:
            write_new(args.out, json.dumps(report, ensure_ascii=False, indent=2) + "\n")
        return report
    if args.scope and not args.base:
        raise Problem("--scope 需要提供原版 --base。")
    if args.out and args.html and args.out.resolve() == args.html.resolve():
        raise Problem("JSON 和 HTML 请使用不同的新文件名。")
    for path in (args.out, args.html):
        if path and (path.exists() or path.is_symlink()):
            raise Problem("输出文件已存在，请使用新文件名。")
    base = Snapshot.load(args.base) if args.base else None
    report = compare(base, target, load_json(args.scope) if args.scope else None)
    report["byte_match"] = base.sha == target.sha if base else None
    report["identity_verified"] = False
    if args.html:
        write_new(args.html, page(report, previews(report, base, target)))
    if args.out:
        write_new(args.out, json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    return {key: report[key] for key in ("state", "counts", "blockers", "byte_match", "identity_verified")}


def main() -> int:
    args = parser().parse_args()
    try:
        result = run(args)
    except (OSError, ValueError, RecursionError) as exc:
        print(json.dumps({"state": "error", "error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 2
    print(json.dumps(result, sort_keys=True, ensure_ascii=False))
    return 1 if result["state"] == "blocked" else 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    sys.exit(main())

