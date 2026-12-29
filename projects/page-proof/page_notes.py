"""Re-open source excerpts against a PDF. No model inference or Internet access."""

from __future__ import annotations
import json
from desk import InputError, verify_question
from retrieval import TextIndex
from backend import read_page
from evidence import mark, page_evidence, coverage
from follow import followups


def lines(page):
    result = []
    for i, line in enumerate(page.lines):
        m = mark(page, [i])
        result.append(dict(text=line.text, block=line.block, box=m[0]["box"] if m else None))
    return result


def words(reader, num):
    if type(num) != int or not 1 <= num <= reader.n:
        raise InputError("请选择当前文件里的页码。")
    page = reader.idx.pages[num - 1] if reader.idx is not None else read_page(reader.doc, num - 1)
    return dict(page=num, lines=lines(page))


def ensure(ok, msg="这份记录格式不完整。请选择查原页导出的 JSON。"):
    if not ok:
        raise InputError(msg)


def normalized(obj):
    return json.loads(json.dumps(obj, ensure_ascii=False, allow_nan=False))


def checked_note(idx, x):
    ensure(type(x) == dict)
    p, a, b = (x.get(k) for k in ("page", "start", "end"))
    ensure(all(type(v) == int for v in (p, a, b)) and 1 <= p <= len(idx.pages))
    page = idx.pages[p - 1]
    ensure(1 <= a <= b <= len(page.lines))
    result = {
        "page": p,
        "start": a,
        "end": b,
        "quote": "\n".join(z.text for z in page.lines[a - 1 : b]),
        "marks": mark(page, range(a - 1, b), "line"),
        "origin": "reader",
    }
    ensure(x == result, f"第 {p} 页的补充摘录与原页不一致。请重新选取原文。")
    return result


def reopen(reader, obj):
    """Validate the source version and reconstruct displayed text from the PDF.

    A ranking or a reader's intent cannot be certified by re-reading text.
    Recorded scores, names, raw HTML and model heat maps are never re-used.
    """
    ensure(isinstance(obj, dict) and obj.get("schema") == "page-proof/1")
    meta = obj.get("source")
    ensure(isinstance(meta, dict))
    ensure(
        meta.get("sha256") == reader.fingerprint,
        "当前 PDF 与记录里的版本不同。请选择当时使用的原文件。",
    )
    ensure(meta.get("pages") == reader.n and meta.get("bytes") == len(reader.raw))
    question = verify_question(obj.get("question"))
    search = obj.get("search")
    ensure(type(search) == str and 0 < len(search) <= 8192)
    old = obj.get("candidates")
    ensure(
        type(old) == list
        and 1 <= len(old) <= min(3, reader.n)
        and all(type(x) == dict for x in old)
    )
    pages = [x.get("page") for x in old]
    valid = lambda n: type(n) == int and 1 <= n <= reader.n
    ensure(all(valid(n) for n in pages) and len(set(pages)) == len(pages))
    groups = {"fast": ["B"], "text": ["H"]}
    mode, method = obj.get("mode"), obj.get("method")
    ensure(type(mode) == str and method in groups.get(mode, []))
    ranks = obj.get("rankings")
    ensure(type(ranks) == dict and ranks.get(method) == pages)
    for k, vals in ranks.items():
        ensure(k in ("B", "E", "H") and type(vals) == list and 1 <= len(vals) <= min(3, reader.n))
        ensure(all(valid(p) for p in vals) and len(set(vals)) == len(vals))
    selected = obj.get("selected_page", pages[0])
    visible = obj.get("visible_page", selected)
    ensure(valid(selected) and selected in pages and valid(visible))
    if reader.idx is None:
        reader.idx = TextIndex(reader.doc)
    idx = reader.idx
    ensure(all(idx.pages[p - 1].lines for p in pages))
    if mode == "text":
        ensure(len(old) == min(3, sum(bool(p.lines) for p in idx.pages)))
    extras = obj.get("manual_excerpts", [])
    ensure(type(extras) == list)
    extras = [checked_note(idx, x) for x in extras]
    hits = []
    for p, hit in zip(pages, old):
        page = idx.pages[p - 1]
        msg = f"第 {p} 页的摘录或标记无法用原件还原。请检查记录或重新查询。"
        # Candidate snippets can depend on a winning passage. Try real
        # passages from this page only; do not call the scoring models.
        for k in [None] + idx.ids[p - 1]:
            fresh = page_evidence(page, question, search, idx.chunks[k] if k is not None else None)
            if fresh["quote"] == hit.get("quote") and all(
                normalized(v) == hit.get(key) for key, v in fresh.items()
            ):
                break
        else:
            raise InputError(msg)
        fresh["links"] = followups(idx, p - 1, fresh, question)
        ensure(normalized(fresh["links"]) == hit.get("links"), msg)
        tail = f" · PDF 第 {p} 页 · {fresh['tag']}" + (
            "\n" + fresh["quote"] if fresh["quote"] else ""
        )
        ensure(hit.get("citation") == str(meta.get("name")) + tail, msg)
        fresh.update(
            citation=reader.name + tail,
            page=p,
            width=round(page.width, 3),
            height=round(page.height, 3),
            cues=[],
            ranks={k: v.index(p) + 1 for k, v in ranks.items() if p in v},
        )
        hits.append(fresh)
    out = dict(
        schema="page-proof/1",
        source=reader.meta(),
        question=question,
        search=search,
        translation="",
        mode=mode,
        method=method,
        rankings=ranks,
        candidates=hits,
        selected_page=selected,
        visible_page=visible,
        manual_excerpts=extras,
        document_gaps=coverage(question, search, idx, hits),
        notes=[],
        reopened=True,
        runtime="replay",
        seconds=0,
    )
    if "focus_excerpt" in obj:
        pos = obj["focus_excerpt"]
        ensure(type(pos) == int and 0 <= pos < len(extras) and extras[pos]["page"] == visible)
        out["focus_excerpt"] = pos
    reader.last = out
    return out
