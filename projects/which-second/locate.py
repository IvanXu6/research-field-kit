"""Query over measured screen transitions. No assigned benchmark labels enter the index."""

from __future__ import annotations
from transitions import clean, key, nums, transitions, docs, STATUS
from footage import UserError, silent
import re
import numpy as np

MODES = ("auto", "change", "return", "undo", "error", "save", "open", "remove", "find")
METHODS = ("diff", "fixed", "screen", "rules", "dense", "no_time", "hybrid")


def intent(q):
    q = clean(q)
    leave = bool(
        re.search(
            r"重[新启]?(?:打?开|载|进|登|启)|再[次]?打开|回到|回来|刷新|退出|关掉|关了|离开|返回后|切回|再进|重访|下次|reopen|returning|reload|again|refresh|back to|after closing",
            q,
        )
    )
    undo = bool(
        re.search(
            r"丢了|消失|还原|退回|恢复|回滚|回到原|没[有]?保[存留]|撤[回销]|变回|未保存|不见|没了|取消|没有了|作废|没生效|改回来|forgot|discard|revert|lost|reset|undo|disappear|rolled back",
            q,
        )
    )
    survive = bool(
        re.search(
            r"还在|还剩|没丢|保留|仍[然是有]|持久|留住|不变|还[有是能]|落盘|写入|居然|依然|还看|same|remain|persist|still|retained",
            q,
        )
    )
    if undo and leave:
        return "undo"
    if (
        (leave and (survive or re.search(r"保存|存好|之前|值|原来|之后|saved|kept", q)))
        or survive
        and re.search(r"保存|改[完过]|关|写入|存了|persist", q)
    ):
        return "return"
    if re.search(
        r"报错|出错|不让|失败|不通过|拦住|非法|格式不|被拒|不合法|异常|阻止|错误|无效|被拦|警告|error|fail|invalid|warning|reject|denied",
        q,
    ):
        return "error"
    if undo:
        return "undo"
    if re.search(
        r"联动|同步|同时|一[起并]|跟[随着]|也[跟变]|连[着带]|带动|自动|随之|多[个处项]|两处|一处|一改|几处|受影响|一起|关联|coupl|togeth|synch|automatic|at once|several|both|recalculat",
        q,
    ):
        return "change"
    if leave:
        return "open"
    if re.search(r"保存|存好|成功|写入|提交反馈|存盘|写好|saved|success|confirm", q):
        return "save"
    if re.search(r"删除|删掉|移除|清除|清空|关闭|去掉|delete|removed|cleared|dismiss", q):
        return "remove"
    return "find"


def words(s):
    pieces = re.findall(r"[a-z][a-z0-9_-]*|[\u3400-\u9fff]+|\d+(?:\.\d+)?", clean(s))
    terms = []
    for seq in pieces:
        if "\u3400" <= seq[0] <= "\u9fff":
            terms.extend(
                c
                for c in seq
                if c
                not in "的了在时到过是把这有一上下就着呢吗将几从后第给再它我那哪让来里个和也看对出"
            )
            terms.extend(seq[i : i + 2] for i in range(len(seq) - 1))
        elif seq not in (
            "an",
            "a",
            "is",
            "to",
            "or",
            "in",
            "was",
            "did",
            "and",
            "of",
            "the",
            "for",
            "where",
            "when",
            "at",
            "then",
            "do",
            "does",
            "is",
            "what",
            "from",
            "it",
            "on",
            "with",
            "as",
        ):
            terms.append(seq)
    return set(terms)


def lexical(q, terms, d):
    v = key(d)
    if not v:
        return 0.0
    if len(v) >= 2 and (v in key(q) or len(key(q)) >= 2 and key(q) in v):
        return 1.0
    other = words(d)

    def weight(w):
        if w[:1].isdigit():
            return 2.5
        return 0.30 if len(w) == 1 else 1.16 if len(w) == 2 else 1.55

    hist = sum(weight(x) for x in sorted(terms & other))
    if not hist:
        return 0.0
    p = hist / max(1.25, sum(weight(x) for x in sorted(other)))
    r = hist / max(1.0, sum(weight(x) for x in sorted(terms)))
    return min(1.0, p**0.7 * r**0.3)


def query_parts(q):
    out = [q]
    parts = [
        x.strip()
        for x in re.split(
            r"[,，。；、？!？：:\n]|然后|以后|之后|的时候|并且|同时|是否|还是|能不能|where|after|when|then",
            q,
            flags=re.I,
        )
        if len(x.strip()) >= 2
    ]
    out += parts[:5]
    if not len(out) > 1:
        small = re.sub(
            r"请问|帮我|找出|哪个地方|什么时候|哪一秒|在哪|画面|时间点|那一刻|那一步|看一下|是否|的片段|了[吗呢么]?|[？。?]|please|find the|show me|the moment",
            " ",
            q,
            flags=re.I,
        )
        if len(small.strip()) >= 2:
            out.append(small.strip())
    return list(dict.fromkeys(out))


def full_text(s):
    return " ".join(o["text"] for o in s["items"])


def joined(ds, maximum=36):
    return " ".join((x["now"] or x["was"])["text"] for x in ds[:maximum] if x["type"] != "out")


def cutoff(x):
    return min(1.0, max(0.0, x))


def unique_top(rows, n=3, sep=0.98):
    result = []
    for row in sorted(rows, key=lambda r: (-round(r["score"], 7), r["t"])):
        if all(abs(r["t"] - row["t"]) >= sep for r in result):
            result.append(row)
        if len(result) >= n:
            break
    return result


def numfit(req, stuff):
    if not req:
        return 0.0
    n = set(nums(stuff))
    return len(n & req) / len(req)


def diff_rank(index):
    return unique_top([dict(t=t, score=d) for t, d in index["energy"]])


def whole(index, q):
    terms = words(q)
    want = set(nums(q))
    rows = []
    for j, state in enumerate(index["states"]):
        items = [v["text"] for v in state["items"]]
        if not items:
            items = [""]
        raw = " ".join(items)
        score = (
            0.72 * max(lexical(q, terms, s) for s in items)
            + 0.28 * lexical(q, terms, raw)
            + 0.39 * numfit(want, raw)
        )
        t = state["t"] if not j or index["uniform"] else index["changes"][j - 1]["t"]
        rows.append(dict(t=t, score=score))
    return unique_top(rows)


def pair_doc(d):
    r = docs(d)
    if d["type"] == "out":
        return [(v, "old") for v in r]
    return [
        (v, "old" if d["was"] and d["was"]["text"] == v and d["type"] == "change" else "new")
        for v in r
    ]


def ordered_items(items, priority):
    return [
        d
        for _, d in sorted(
            enumerate(items), key=lambda p: (p[0] != priority, p[1]["type"] != "change", p[0])
        )
    ]


class Locator:
    def __init__(self, data, model=None, progress=silent):
        self.data = data
        self.states = data["states"]
        self.events = transitions(data)
        texts = {}
        for event in self.events:
            event["views"] = []
            for d in event["pieces"]:
                view = []
                for raw, side in pair_doc(d):
                    if len(raw.rstrip()) > 0:
                        view.append((texts.setdefault(raw, len(texts)), side))
                event["views"].append(view)
        self.texts = list(texts)
        self.lookup = texts
        self.vec = None
        self.model = model
        if model is not None:
            progress("整理变化前后的文字", 0, len(self.texts))
            self.vec = self.model.embed(self.texts)
            progress("整理变化前后的文字", len(self.texts), len(self.texts))

    def search(self, q, method="hybrid", mode="auto", limit=3):
        if method == "diff":
            return diff_rank(self.data)
        if method == "screen":
            return whole(self.data, q)
        if not isinstance(q, str) or not 1 <= len(q.strip()) <= 280:
            raise UserError("请用不超过 280 个字描述要找的操作。")
        if mode not in MODES:
            raise UserError("请重新选择查找方式。")
        dense = method != "rules" and self.model is not None and self.texts
        kind = (intent(q) if mode == "auto" else mode) if method != "no_time" else "find"
        parts = query_parts(q)
        terms = words(q)
        want = set(nums(q))
        kw = np.array([lexical(q, terms, t) for t in self.texts], dtype=float)
        raw = np.zeros(len(kw))
        sem = raw.copy()
        if dense:
            qs = self.model.embed(parts)
            sims = self.vec @ qs.T
            raw = sims.max(axis=1)
            sem = np.clip((raw - 0.695) / 0.19, 0, 1)
        combined = kw if not dense else sem if method == "dense" else 0.57 * kw + 0.43 * sem
        shift = method != "no_time"
        rows = []
        for slot, e in enumerate(self.events):
            choices = []
            for j, view in enumerate(e["views"]):
                d = e["pieces"][j]
                for ix, side in view:
                    w = 1.0
                    if shift and side == "old" and kind not in ("undo", "remove"):
                        w = 0.43 if d["now"] else 0.28
                    if shift and d["type"] == "near":
                        w *= 0.64
                    choices.append((float(combined[ix]) * w, -j, ix))
            val, negj, ix = max(choices, default=(0.0, 0, -1))
            literal = max(
                (
                    float(kw[i])
                    * (
                        0.4
                        if shift
                        and self.events[slot]["pieces"][-j]["type"] == "out"
                        and kind != "remove"
                        else 1
                    )
                    for _, j, i in choices
                ),
                default=0.0,
            )
            semantic = float(raw[ix]) if ix >= 0 else 0.0
            adds = [z["now"]["text"] for z in e["pieces"] if z["now"] and z["type"] != "near"]
            rems = [
                z["was"]["text"]
                for z in e["pieces"]
                if z["was"] and z["type"] not in ("near", "change")
            ]
            targets = [
                z["now"]["text"]
                for z in e["pieces"]
                if z["type"] == "change" and not STATUS.search(z["now"]["text"])
            ]
            number_text = " ".join(adds if kind != "remove" else rems + adds)
            match = numfit(want, number_text)
            # Ordinary actions use local before/after text. Special questions require real ordered links.
            bonus = 0.0
            chain = None
            qualified = True
            reason = ""
            precursor = None
            if shift:
                bonus += 0.065 * e["mark"]["power"] - 0.105 * int(e["cut"])
                if not adds and rems and kind not in ("remove", "undo"):
                    bonus -= 0.12
                if kind == "change":
                    required = (
                        3
                        if re.search(r"另(?:外)?两|其[他余]两|三[个处项]|two other|three", q, re.I)
                        else 2
                    )
                    qualified = e["linked"] and e["n_changes"] >= required
                    bonus += (
                        0.52 * qualified + 0.035 * min(6, e["n_changes"]) + 0.035 * e["numeric"]
                    )
                    if (
                        e["failed"]
                        or any(re.search(r"(?<!\d)0(?:\.00)?(?!\d)", x) for x in targets)
                        and not want
                    ):
                        bonus -= 0.14
                    if not qualified:
                        reason = "未确认同一时刻有多处读数变化。"
                elif kind in ("return", "undo"):
                    picks = []
                    for r in e["returns"]:
                        rows2 = [
                            v
                            for v in r["rows"]
                            if v["outcome"] == ("same" if kind == "return" else "reverted")
                        ]
                        if not rows2:
                            continue
                        texts = [s for v in rows2 for s in docs(v["pair"])]
                        ids = [self.lookup[s] for s in texts if s in self.lookup]
                        value, k = max(((float(combined[k]), k) for k in ids), default=(0.0, -1))
                        num = numfit(
                            want,
                            " ".join(v["seen"]["text"] for v in rows2)
                            if kind == "return"
                            else " ".join(texts),
                        )
                        strength = (
                            0.55 * value
                            + 0.44 * num
                            + 0.04 * min(len(rows2), 4)
                            + 0.16 * (r["receipt"] is not None and kind == "return")
                        )
                        picks.append((strength, {**r, "rows": rows2}, value, k, num, ids))
                    if picks:
                        strength, chain, score, k, match, ids = max(picks, key=lambda p: p[0])
                        val = score
                        ix = k
                        literal = max((float(kw[j]) for j in ids), default=0.0)
                        semantic = float(raw[ix]) if ix >= 0 else 0.0
                        bonus = (
                            0.85
                            + 0.05 * min(len(chain["rows"]), 5)
                            + 0.28 * (chain["receipt"] is not None and kind == "return")
                        )
                    if chain is None:
                        qualified = False
                        reason = (
                            "没有看到修改、离开和重现这三个相连的画面。"
                            if kind == "return"
                            else "没有找到离开后恢复原值的画面。"
                        )
                    elif kind == "return" and chain["receipt"] is None:
                        qualified = False
                        reason = "同值再次出现，但没有识别到保存反馈。"
                elif kind == "save":
                    qualified = e["saved"]
                    bonus += 0.71 * qualified
                    if not qualified:
                        reason = "没有在新出现的文字里找到保存反馈。"
                    elif want and match < 1:
                        for prev in self.events[:slot][::-1]:
                            if prev["cut"] or prev["saved"] or e["t"] - prev["t"] > 12:
                                break
                            target = " ".join(
                                p["now"]["text"]
                                for p in prev["pieces"]
                                if p["type"] in ("change", "in")
                            )
                            if (
                                numfit(want, target) == 1
                                and numfit(want, full_text(self.states[e["after"]])) == 1
                            ):
                                precursor = prev["after"]
                                match = 1.0
                                break
                elif kind == "error":
                    qualified = e["failed"]
                    bonus += 0.71 * qualified
                    if not qualified:
                        reason = "没有识别到新出现的失败或校验提示。"
                elif kind == "open":
                    qualified = e["cut"]
                    bonus += 0.42 * qualified + 0.24 * bool(e["crossing"])
                    if not qualified:
                        reason = "没有看到明显的页面切换。"
                elif kind == "remove":
                    qualified = bool(rems) and not e["cut"]
                    bonus += 0.23 * qualified
                    if not qualified:
                        reason = "没有看到目标文字单独消失。"
            # A direct number miss always takes precedence over a plausible action pattern.
            if want and match < 1:
                qualified = False
                reason = "没有在对应变化里找到问题中的全部数字。"
            if not e["pieces"] and not chain:
                qualified = False
                reason = "只检测到像素变化，未能读出目标文字。"
            elif not (literal >= 0.22 or semantic >= 0.823 or (want and match == 1)) and not reason:
                if (
                    kind in ("change", "return", "undo", "save", "error", "open")
                    and qualified
                    and (literal >= 0.08 or semantic >= 0.755)
                ):
                    pass
                else:
                    qualified = False
                    reason = "问题用语和变动内容重合较少，请看录屏核对。"
            score = val + 0.54 * match + bonus
            if want and match < 1:
                score -= 0.37
            if shift and kind != "find":
                score += 0.09 * qualified
            rows.append(
                dict(
                    t=e["t"],
                    score=round(float(score), 6),
                    event=slot,
                    kind=kind,
                    qualified=bool(qualified),
                    gap=reason,
                    chain=chain,
                    precursor=precursor,
                    focus=-negj,
                    term=self.texts[ix] if ix >= 0 else "",
                    literal=round(literal, 4),
                    semantic=round(semantic, 4),
                )
            )
        return unique_top(rows, limit)
