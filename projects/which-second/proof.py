"""Human-reviewable times, linked observations and a proposed export interval."""

from __future__ import annotations
from locate import nums, key, words, lexical
from transitions import FAILED, SAVED, STATUS, DIRTY
import re

ACTIONS = {
    "change": "多处变化",
    "return": "重开后核对",
    "undo": "查找回退",
    "save": "保存反馈",
    "error": "异常提示",
    "open": "切换页面",
    "remove": "内容消失",
    "find": "画面线索",
}


def simple(t):
    return str(t).replace("\n", " ").replace("\r", " ")[:90].strip()


def value(d, k):
    return simple((d.get(k) or {}).get("text", ""))


def order(d, q, focus, kind):
    label = simple(d["label"])
    a, b = value(d, "was"), value(d, "now")
    raw = b or a
    genuine = d["type"] == "change" and not STATUS.search(raw)
    return (
        bool(
            kind == "error"
            and FAILED.search(b)
            or kind == "save"
            and SAVED.search(b)
            and not DIRTY.search(b)
        ),
        bool(kind == "remove" and d["type"] == "out"),
        genuine,
        len(set(nums(q)) & set(nums(raw))),
        bool(re.fullmatch(r"\d+([.]\d+)?", raw)),
        d == focus,
        lexical(q, words(q), raw + " " + label),
        d["type"] == "in",
        d["type"] != "near",
    )


def phrase(p):
    a, b = value(p, "was"), value(p, "now")
    if not a:
        return b
    if not b:
        return a + " 消失"
    if a == b:
        return b
    return a + " → " + b


def mark(d):
    # Use observed OCR rectangles. The neighbouring label is a hint and need not be true.
    return dict(
        old=value(d, "was"), new=value(d, "now"), near=simple(d.get("label", "")), type=d["type"]
    )


def note(row, e):
    if not row["qualified"]:
        return row["gap"] or "建议回看画面。"
    return dict(
        change="几处内容在同一段时间变了，回看可核对先后。",
        undo="离开后，原先的读数再次出现。",
        save="出现了保存或提交提示。",
        error="出现了可能的异常提示。",
        return_="修改后出现保存提示，离开再回来时能看到相同内容。",
        open="页面发生了明显变化。",
        remove="在下一幅画面中没有再读到这段文字。",
        find="根据附近的文字和画面变化找到。",
    )["return_" if row["kind"] == "return" else row["kind"]]


def make_candidate(idx, row, q):
    e = idx.events[row["event"]]
    chain = row.get("chain")
    kind = row["kind"]
    anchor = e["t"]
    states = idx.states
    trace = []

    def add(i, label, pieces=(), side="now", seen=(), suggest=""):
        objs = seen or [p[side] for p in pieces if p[side]]
        boxes = []
        texts = []
        for o in objs:
            if o["b"] in boxes:
                continue
            boxes.append(o["b"])
            texts.append(simple(o["text"]))
            if len(texts) >= 6:
                break
        if trace and trace[-1]["state"] == i:
            prev = trace[-1]
            prev.update(
                role=prev["role"] + " · " + label,
                boxes=(prev["boxes"] + boxes)[:6],
                texts=(prev["texts"] + texts)[:6],
            )
            return
        trace.append(
            dict(state=i, at=states[i]["t"], role=label, boxes=boxes, texts=texts, hint=suggest)
        )

    def receipt(i):
        return [
            x
            for x in idx.events[i - 1]["pieces"]
            if x["type"] in ("change", "in")
            and SAVED.search(value(x, "now"))
            and not DIRTY.search(value(x, "now"))
        ]

    def ordered(v):
        focus = v["pieces"][row["focus"]] if v == e and row["focus"] < len(v["pieces"]) else None
        return sorted(v["pieces"], key=lambda d: order(d, q, focus, kind), reverse=True)

    opening = e
    if chain:
        opening = idx.events[chain["edit"] - 1]
        group = sorted(chain["rows"], key=lambda it: order(it["pair"], q, None, kind), reverse=True)
        pieces = [v["pair"] for v in group]
        show = pieces[:5]
        add(opening["before"], "改动前", show, "was")
        add(chain["edit"], "改动后", show)
        if chain["receipt"] is not None:
            add(chain["receipt"], "保存提示", receipt(chain["receipt"]))
        add(chain["gap"], "切走", suggest="中间出现了不同的画面")
        add(
            chain["after"],
            "再次出现" if kind == "return" else "变回原值",
            seen=[x["seen"] for x in group[:5]],
        )
        first = pieces[0]
        new = value(first, "now")
        again = simple(group[0]["seen"]["text"])
        title = (
            (new + " → " + again + "（回到原值）") if kind == "undo" else ("回来后仍有 " + again)
        )
        if not row["qualified"] and kind == "return":
            title = "重现画面中的 " + again
        last = {key(x["pair"]["now"]["text"]): simple(x["seen"]["text"]) for x in group}
    else:
        pieces = ordered(e)
        if row.get("precursor"):
            opening = idx.events[row["precursor"] - 1]
            show0 = ordered(opening)[:5]
            add(opening["before"], "改动前", show0, "was")
            add(opening["after"], "改动后", show0)
        else:
            add(e["before"], "变化前", pieces[:5], "was")
        specific = [
            d for d in pieces if d["type"] == "change" and not STATUS.search(value(d, "now"))
        ]
        if kind == "save" and e["saved"]:
            show = receipt(e["after"])
            label = "保存提示"
        elif kind == "error" and e["failed"]:
            show = [d for d in pieces if FAILED.search(value(d, "now"))]
            label = "异常提示"
        else:
            show = (specific if kind == "change" and specific else pieces)[:5]
            label = "变化后"
        if kind == "remove" and pieces and pieces[0]["type"] == "out":
            show = []
        add(e["after"], label, show)
        if kind == "change" and e["linked"]:
            title = str(e["n_changes"]) + " 处文字变化 · " + phrase(specific[0])
        elif show:
            title = phrase(show[0])
        elif pieces:
            title = phrase(pieces[0])
        else:
            title = "画面有变化"
        if e["cut"] and not chain and not show:
            title = "切换画面"
        last = {}
    start = max(0.0, min(opening["mark"]["from_time"] - 1.2, trace[0]["at"] - 0.05))
    end = min(idx.data["media"]["duration"], max(e["mark"]["until"] + 1.9, trace[-1]["at"] + 0.65))
    if end - start > 180:
        start = end - 180
    changes = [
        {**mark(d), **({"again": last.get(key(value(d, "now")))} if last else {})}
        for d in pieces[:6]
    ]
    return dict(
        t=anchor,
        at=trace[-1]["at"],
        kind=kind,
        action=ACTIONS[kind],
        title=title[:76],
        qualified=row["qualified"],
        reason=note(row, e),
        start=round(start, 3),
        end=round(end, 3),
        changes=changes,
        trace=trace,
        matched=simple(row["term"]),
        rank_score=row["score"],
        pixel_fraction=e["mark"]["area"],
    )


def overview(idx):
    m = idx.data["media"]
    return dict(
        media={k: m[k] for k in ("duration", "width", "height", "sha256", "has_audio", "fps")},
        events=[x["t"] for x in idx.events],
        frames=len(idx.states),
        proposals=idx.data["proposals"],
    )


def answers(idx, q, mode="auto", method="hybrid"):
    rows = idx.search(q, mode=mode, method=method)
    return dict(
        schema="which-second/1",
        question=q,
        method=method,
        mode=mode,
        **overview(idx),
        candidates=[make_candidate(idx, r, q) for r in rows],
    )


def receipt_json(ans, selected, start, end, clip=None):
    row = ans["candidates"][selected] if selected is not None else None
    trace = row["trace"] if row else []
    record = dict(
        schema="which-second/record/1",
        source=ans["media"],
        question=ans["question"],
        method=ans["method"],
        suggestion=row,
        interval=dict(start=start, end=end),
        contains_all_steps=all(start - 1e-5 <= u["at"] < end for u in trace) if trace else None,
        review="这些是画面中的可见记录。OCR 可能有误，保存提示和重现的值不能证明服务器已持久化。",
    )
    if clip:
        record["clip"] = clip
    return record
