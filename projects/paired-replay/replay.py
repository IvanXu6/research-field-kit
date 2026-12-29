"""Freeze independent alert lists before inspecting outcome tags. Python 3.11+."""
from __future__ import annotations

import argparse
import csv
from collections import Counter
from hashlib import sha256
from io import StringIO
import json
from math import comb
from pathlib import Path
import re
import sys

VERSION = "0.1.0"
FORMAT = "paired-replay/1"
PRED = ["id", "a_score", "a_issue", "b_score", "b_issue"]
LABEL = ["id", "outcome", "actual"]
SIDES = ("a", "b")
MAX_ROWS = 5000
MAX_BYTES = 10 * 1024 * 1024
STATES = ("corrected", "quiet", "unclear")


def key(s):
    """Short tags only. Cannot start a spreadsheet formula or encode a path."""
    return (isinstance(s, str) and bool(re.fullmatch(r"[\w][\w. -]{0,79}", s))
            and s == s.strip())


def raw(path):
    if not path.is_file():
        raise ValueError("需要本地普通文件。")
    with path.open("rb") as stream:
        data = stream.read(MAX_BYTES + 1)
    if not 0 < len(data) <= MAX_BYTES:
        raise ValueError("输入为空或超过 10 MiB。")
    return data


def rows(data, fields):
    reader = csv.reader(StringIO(data.decode("utf-8-sig"), newline=""), strict=True)
    if next(reader, None) != fields:
        raise ValueError("请按这个顺序写 CSV 表头 " + ",".join(fields))
    seen, result = set(), []
    for i, items in enumerate(reader, start=2):
        if not items:
            continue
        if len(items) != len(fields):
            raise ValueError(f"第 {i} 行列数不对。")
        if not key(items[0]) or items[0] in seen:
            raise ValueError(f"第 {i} 行的 id 重复或格式有误。")
        seen.add(items[0])
        result.append(dict(zip(fields, items)))
        if len(result) > MAX_ROWS:
            raise ValueError(f"每次最多 {MAX_ROWS} 条。")
    if not result:
        raise ValueError("请在表头后加入记录。")
    return result


def csv_text(lines):
    out = StringIO(newline="")
    csv.writer(out, lineterminator="\n").writerows(lines)
    return out.getvalue()


def predictions(data):
    items = rows(data, PRED)
    for i, r in enumerate(items, start=2):
        for side in SIDES:
            score, issue = r[side+"_score"], r[side+"_issue"]
            if score not in ("0", "1", "2", "3") or not (key(issue) if score != "0" else issue == ""):
                raise ValueError(f"第 {i} 行 {side.upper()} 请填 0 至 3。0 留空问题，正分要给一个问题标签。")
            r[side+"_score"] = int(score)
    return items


def outcomes(data):
    items = rows(data, LABEL)
    for i, item in enumerate(items, start=2):
        result, tags = item["outcome"], item["actual"]
        if result not in STATES:
            raise ValueError(f"第 {i} 行请填 corrected、quiet 或 unclear。")
        codes = tags.split("|") if tags else []
        if ((result == "corrected") != bool(codes) or not all(map(key, codes))
                or len(codes) > 12 or len(codes) != len(set(codes))):
            raise ValueError(f"第 {i} 行仅 corrected 要填实际问题。多个标签用 | 分开。")
        item["actual"] = codes
    return {item["id"]: item for item in items}


def seal(data, budget):
    items = predictions(data)
    if type(budget) is not int or budget < 1:
        raise ValueError("请在看反馈前指定每种方法能提醒的次数，至少 1 次。")
    selected = {}
    for side in SIDES:
        score = side + "_score"
        # Python's stable sort preserves the common, predeclared row order.
        ranked = sorted((r for r in items if r[score]), key=lambda r: -r[score])
        if len(ranked) < budget:
            raise ValueError(f"{side.upper()} 只有 {len(ranked)} 条非零预测，无法用满名额。请在揭晓前统一降低名额。")
        selected[side] = [r["id"] for r in ranked[:budget]]
    return {"format": FORMAT, "version": VERSION, "sha256": sha256(data).hexdigest(),
            "budget": budget, "rows": len(items), "tie": "file-order", "selected": selected}


def encode(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, indent=2) + "\n"


def freeze(path, budget, out):
    data = raw(path)
    plan = seal(data, budget)
    ids = [r["id"] for r in predictions(data)]
    text = encode(plan)
    pin = sha256(text.encode()).hexdigest()
    blank = csv_text([LABEL]+[[k, "", ""] for k in ids])
    save(out, {"plan.json": text, "feedback.csv": blank, "plan.sha256": pin + "\n"})
    return {"phase": "frozen", "rows": len(ids), "budget": budget, "pin": pin}


def paired(x, y, group):
    only_a = len(x - y)
    only_b = len(y - x)
    m = only_a + only_b
    p = min(1.0, 2 * sum(comb(m, i) for i in range(min(only_a, only_b)+1)) / 2**m)
    return {"a_only": only_a, "b_only": only_b, "both": len(x & y),
            "neither": len(group - (x | y)), "discordant": m, "exact_two_sided": p}


def tie_range(items, side, selected, possible):
    score = side+"_score"
    boundary = min(r[score] for r in items if r["id"] in selected)
    above = {r["id"] for r in items if r[score] > boundary}
    tied = {r["id"] for r in items if r[score] == boundary}
    quota = len(selected)-len(above)
    hits = len(possible & tied)
    fixed = len(above & possible)
    return {"cutoff": boundary, "tied": len(tied), "slots": quota,
            "min_hits": fixed+max(0, quota-(len(tied)-hits)), "max_hits": fixed+min(hits, quota),
            "uniform_expected_hits": fixed+quota*hits/len(tied)}


def score(items, selected, truth):
    ids = [r["id"] for r in items]
    if set(ids) != set(truth):
        raise ValueError("反馈与预测 id 集合不同，不能删除难判的记录。请标为 unclear。")
    groups = {o: {k for k in ids if truth[k]["outcome"] == o} for o in STATES}
    per = [{"id": k, "outcome": truth[k]["outcome"], "actual": "|".join(truth[k]["actual"])} for k in ids]
    stats, good, alerts = {}, {}, {}
    for side in SIDES:
        chosen = set(selected[side])
        possible = set()
        totals = Counter()
        for item, row in zip(items, per):
            code, k = item[side+"_issue"], item["id"]
            if code in truth[k]["actual"]:
                possible.add(k)
            if k not in chosen:
                status = "outside" if code else "silent"
            elif k not in groups["corrected"]:
                status = row["outcome"]
            else:
                status = "hit" if k in possible else "other"
            row[side+"_issue"], row[side+"_status"] = code, status
            totals[status] += 1
        good[side] = chosen & possible
        alerts[side] = chosen & groups["quiet"]
        stats[side] = {**{s: totals[s] for s in ("hit","other","quiet","unclear","outside","silent")},
                       "alerts": len(chosen), "hit_per_slot": len(good[side])/len(chosen),
                       "recall": len(good[side])/len(groups["corrected"]) if groups["corrected"] else None,
                       "tie": tie_range(items, side, chosen, possible)}
    result = {"format": FORMAT, "version": VERSION, "eligible": len(ids),
              "outcomes": {o: len(keys) for o, keys in groups.items()}, "methods": stats,
              "same_slots": len(set(selected["a"]) & set(selected["b"])),
              "hits_b_minus_a": len(good["b"])-len(good["a"]),
              "hit_pairs": paired(good["a"], good["b"], groups["corrected"]),
              "quiet_pairs": paired(alerts["a"], alerts["b"], groups["quiet"])}
    return result, per


def evaluate(prediction, frozen, feedback, out, pin=None):
    data, plan_data = raw(prediction), raw(frozen)
    current = sha256(plan_data).hexdigest()
    if pin is not None and pin.lower() != current:
        raise ValueError("计划与独立保存的摘要不一致。")
    plan = json.loads(plan_data.decode("utf-8"))
    if not isinstance(plan, dict):
        raise ValueError("计划格式不对。")
    expected = seal(data, plan.get("budget"))
    if plan_data != encode(expected).encode():
        raise ValueError("预测、行序或计划有改动。请使用当初冻结的文件。")
    labels = raw(feedback)
    report, per = score(predictions(data), expected["selected"], outcomes(labels))
    report["plan_sha256"] = current
    report["prediction_sha256"] = expected["sha256"]
    report["feedback_sha256"] = sha256(labels).hexdigest()
    report["checked_external_pin"] = pin is not None
    header = ["id","outcome","actual","a_issue","a_status","b_issue","b_status"]
    result = csv_text([header]+[[row[name] for name in header] for row in per])
    from view import render
    save(out, {"report.json": encode(report), "decisions.csv": result,
               "report.html": render(report, per)})
    return {"phase":"evaluated","alerts_each":expected["budget"],
            "hits":[report["methods"][k]["hit"] for k in SIDES],
            "quiet_alerts":[report["methods"][k]["quiet"] for k in SIDES],
            "unclear_alerts":[report["methods"][k]["unclear"] for k in SIDES],
            "same_slots":report["same_slots"], "checked_external_pin":pin is not None}


def save(out, outputs):
    if out.exists() or out.is_symlink():
        raise ValueError("输出目录已存在，请换一个新目录。")
    out.mkdir(parents=True, exist_ok=False)
    for name, text in outputs.items():
        with (out/name).open("x", encoding="utf8", newline="\n") as stream:
            stream.write(text)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--version", action="version", version=VERSION)
    cmds = ap.add_subparsers(dest="command", required=True)
    for name in ("freeze", "score"):
        p = cmds.add_parser(name)
        p.add_argument("predictions", type=Path)
        p.add_argument("--out", type=Path, required=True)
        if name == "freeze":
            p.add_argument("--budget", required=True, type=int)
        else:
            p.add_argument("--plan", type=Path, required=True)
            p.add_argument("--feedback", type=Path, required=True)
            p.add_argument("--pin", help="optional independent SHA-256 of plan.json")
    args = ap.parse_args()
    try:
        if args.command == "freeze":
            result = freeze(args.predictions, args.budget, args.out)
        else:
            result = evaluate(args.predictions, args.plan, args.feedback, args.out, args.pin)
        print(json.dumps(result, ensure_ascii=False))
    except (OSError, ValueError, csv.Error, RecursionError) as exc:
        print(json.dumps({"error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    sys.exit(main())

