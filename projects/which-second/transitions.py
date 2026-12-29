"""Observable states. Only before/after pixels and OCR enter this module."""

from __future__ import annotations
import re, unicodedata


def clean(text):
    return unicodedata.normalize("NFKC", str(text)).lower().strip()


def key(text):
    return re.sub(r"[\s,，·•_¥$€£~:：|<>「」【】（）()]+", "", clean(text)).rstrip("。")


def nums(text):
    raw = re.sub(r"(?<=\d),(?=\d{3}\b)", "", clean(text))
    raw = re.sub(r"(?<=\d),(?=\d{3})", "", raw)
    return list(dict.fromkeys(re.sub(r"\.0+$", "", x) for x in re.findall(r"\d+(?:\.\d+)?", raw)))


SAVED = re.compile(
    r"已(?:成功)?(?:保存|写入|提交|发布|更新|同步|应用|存入|生效)|(?:保存|提交|写入|存储|更新|发布|同步|更改|操作|修改)(?:已)?(?:完成|成功)|\b(saved|persisted|applied|updated|published|submitted|successfully|synced)\b",
    re.I,
)
FAILED = re.compile(
    r"失败|错误|无效|不能为空|格式不|未通过|不得|须为|不可用|不能|超限|超出|请先|重试|至少|failed|invalid|rejected|cannot|can.t|incorrect|error|unable |try again|required|not saved",
    re.I,
)
DIRTY = re.compile(r"待保存|未保存|尚未|草稿|未提交|未同步|\b(?:unsaved|pending|draft)\b", re.I)
STATUS = re.compile(
    r"已保存|未保存|未提交|保存成功|已提交|已更新|已归档|没有改动|草稿|已同步|待保存|未同步|\b(saved|unsaved|pending|draft|updated|synced|published)\b",
    re.I,
)


def center(b):
    return ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)


def dist(a, b):
    x, y = center(a)
    u, v = center(b)
    return abs(x - u) + abs(y - v)


def near(a, b):
    x, y = center(a)
    u, v = center(b)
    dy = abs(y - v)
    dx = min(abs(x - u), abs(a[0] - b[0]), abs(a[2] - b[2]))
    if dy > 0.028 or dx > 0.045:
        return 1.0
    return 1.65 * dy + dx


def intersection(a, b):
    return max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))


def names(a):
    return [key(z["text"]) for z in a]


def similar(s, t):
    if not s or not t:
        return 0.0
    return 2 * len(s & t) / (len(s) + len(t))


def contextual(rows, idx):
    line = rows[idx]
    l, t, r, b = line["b"]
    x, y = center(line["b"])
    pool = []
    for j, c in enumerate(rows):
        if (
            j == idx
            or len(key(c["text"])) < 2
            or not re.search(r"[a-zA-Z\u3400-\u9fff]", c["text"])
        ):
            continue
        u, v = center(c["b"])
        a, _, right, bot = c["b"]
        dy = y - v
        same = abs(dy) < 0.024 and right < l + 0.01 and l - right < 0.33
        over = 0 < dy < 0.145 and bot < t + 0.015 and min(abs(a - l), abs(x - u)) < 0.095
        if same:
            pool.append((l - right + abs(dy) * 5, c["text"]))
        if over:
            pool.append((dy * 1.05 + min(abs(a - l), abs(x - u)), c["text"]))
    return min(pool)[1] if pool else ""


def differences(before, after, im):
    old, new = before["items"], after["items"]
    oks = names(old)
    nks = names(new)
    left = set(range(len(oks)))
    right = set(range(len(nks)))
    same = []
    for i in range(len(oks)):
        poss = [j for j in right if nks[j] == oks[i]]
        if poss:
            j = min(poss, key=lambda k: dist(old[i]["b"], new[k]["b"]))
            left.remove(i)
            right.remove(j)
            same.append((i, j))
    ratio = 2 * len(same) / max(1, len(old) + len(new))
    cut = (ratio < 0.46 and (len(old) + len(new) >= 7 or im["area"] > 0.07)) or im["area"] > 0.45
    pairs = []
    if not cut:
        options = sorted((near(old[i]["b"], new[j]["b"]), i, j) for i in left for j in right)
        for d, i, j in options:
            if d < 0.065 and i in left and j in right:
                pairs.append((i, j))
                left.remove(i)
                right.remove(j)
    diffs = []

    def add(i, j, kind):
        a = old[i] if i is not None else None
        z = new[j] if j is not None else None
        label = (contextual(new, j) if z else contextual(old, i)) if not cut else ""
        diffs.append(dict(was=a, now=z, label=label, type=kind))

    for i, j in pairs:
        add(i, j, "change")
    for j in sorted(right):
        add(None, j, "in")
    for i in sorted(left):
        add(i, None, "out")
    if not cut:
        selected = []
        for i, j in same:
            rect = new[j]["b"]
            score = max(
                (
                    intersection(rect, u) / max(0.00001, (rect[2] - rect[0]) * (rect[3] - rect[1]))
                    for u in im["regions"]
                ),
                default=0,
            )
            if score >= 0.15:
                selected.append((score, i, j))
        if not diffs and not selected and im["regions"]:
            coords = im["regions"][0]
            n = sorted((dist(coords, new[j]["b"]), i, j) for i, j in same)
            if n and n[0][0] < 0.17:
                selected.append((0, *n[0][1:]))
        for _, i, j in sorted(selected, reverse=True)[:5]:
            add(i, j, "near")
    introduced = [x["now"]["text"] for x in diffs if x["type"] in ("change", "in")]
    saved = any(
        SAVED.search(y) and not FAILED.search(y) and not DIRTY.search(y) for y in introduced
    )
    failed = any(FAILED.search(y) for y in introduced)
    changes = [
        d
        for d in diffs
        if d["type"] == "change"
        and not STATUS.search(d["now"]["text"])
        and not STATUS.search(d["was"]["text"])
    ]
    boxes = [z["now"]["b"] for z in changes]
    spread = max([dist(b, a) for b in boxes for a in boxes] + [0])
    nareas = len(boxes)
    linked = nareas >= 2 and spread > 0.16 and not cut
    has_number = any(nums(x["now"]["text"]) != nums(x["was"]["text"]) for x in changes)
    return dict(
        cut=cut,
        similarity=round(ratio, 3),
        pieces=diffs,
        saved=saved and not cut,
        failed=failed and not cut,
        linked=linked,
        n_changes=nareas,
        numeric=has_number,
        returns=[],
        crossing=None,
    )


def transitions(data):
    states = data["states"]
    events = []
    groups = [set(names(z["items"])) - {""} for z in states]
    for k, mark in enumerate(data["changes"]):
        i = k + 1
        entry = differences(states[k], states[i], mark)
        entry.update(before=k, after=i, t=mark["t"], mark=mark)
        events.append(entry)
        if not entry["cut"] or i < 3:
            continue
        # Require an intervening dissimilar screen before using any term as a "return".
        for prior in range(i - 2, 0, -1):
            if states[i]["t"] - states[prior]["t"] > 70:
                break
            same = similar(groups[i], groups[prior])
            if same < 0.59:
                continue
            gap = min(range(prior + 1, i), key=lambda p: similar(groups[p], groups[i]))
            if similar(groups[gap], groups[i]) > 0.46:
                continue
            entry["crossing"] = dict(prior=prior, gap=gap, after=i)
            for a in range(prior, 0, -1):
                edit = events[a - 1]
                if edit["cut"] or states[prior]["t"] - states[a]["t"] > 30:
                    break
                changed = []
                for row in edit["pieces"]:
                    if row["type"] not in ("in", "change"):
                        continue
                    now = row["now"]
                    if not now or min(now["conf"], (row["was"] or now)["conf"]) < 0.57:
                        continue
                    if (
                        STATUS.search(now["text"])
                        or SAVED.search(now["text"])
                        or FAILED.search(now["text"])
                    ):
                        continue
                    new = key(now["text"])
                    old = key(row["was"]["text"]) if row["was"] else ""
                    if not new or new not in groups[prior] or new in groups[gap]:
                        continue
                    if new in groups[i]:
                        outcome = "same"
                    elif (
                        old
                        and old in groups[i]
                        and old not in groups[prior]
                        and old not in groups[gap]
                    ):
                        outcome = "reverted"
                    else:
                        continue
                    token = new if outcome == "same" else old
                    again = min(
                        (p for p in states[i]["items"] if key(p["text"]) == token),
                        key=lambda z: dist(z["b"], now["b"]),
                    )
                    if dist(again["b"], now["b"]) > 0.25:
                        continue
                    changed.append(dict(pair=row, seen=again, outcome=outcome))
                if changed:
                    receipt = next((j for j in range(a, prior + 1) if events[j - 1]["saved"]), None)
                    entry["returns"].append(
                        dict(edit=a, receipt=receipt, prior=prior, gap=gap, after=i, rows=changed)
                    )
            break
    return events


def docs(d):
    """Return OCR strings only. Evidence labels in the player do not enter the model."""
    after = (d.get("now") or {}).get("text", "")
    before = (d.get("was") or {}).get("text", "")
    label = d.get("label", "")
    vals = []
    if after:
        vals.append(after)
        if label:
            vals.extend([label + " " + after, label])
    if before and before != after:
        vals.append(before)
    return list(dict.fromkeys(x for x in vals if x))
