"""Map candidate pages to inspectable original lines. No generated answer."""

import re, math
from collections import Counter
from retrieval import lexical, clean, join_lines
from table_cells import (
    captions,
    resolve,
    refs,
    numbers,
    numlit,
    compact,
    has,
    NUMCELL,
    surface,
)
from bilingual import CJK, LEXICON

SCOPE = re.compile(
    r"\b(?:always|all|every|universally|regardless|never|guarantee\w*|must|causes?|proves?)\b|一定|总是|必然|始终|所有|全部|任何|越.+越|导致|证明|永远|均能",
    re.I,
)
COMPARE = re.compile(
    r"\b(?:above|below|over|less|more|higher|lower|not|exceed\w*|than|at least)\b|高于|低于|超过|不低|不超|少于|大于|小于|至少|至多|不是|并非|提升|下降|差值|提高|约为|[<>≤≥]",
    re.I,
)


def mark(page, ids, role="line"):
    out = []
    for i in ids:
        if i is None:
            continue
        x, y, a, b = page.lines[i].box
        box = [
            round(min(1, max(0, n)), 6)
            for n in (x / page.width, y / page.height, a / page.width, b / page.height)
        ]
        if box[0] < box[2] and box[1] < box[3]:
            out.append(dict(box=box, role=role))
    return out


def tokens_missing(q, text):
    # Only literals, with their original units. Do not conflate percentages and bare numbers.
    return [v for v in numbers(q) if v not in set(numbers(text))]


def identifiers(q):
    items = re.findall(
        r"(?<![A-Za-z0-9])(?:[A-Za-z][A-Za-z0-9+]*[-._][A-Za-z0-9.]+(?:[-_][A-Za-z0-9.]+)*|[A-Z][A-Z0-9]{2,}|[A-Za-z][A-Za-z0-9]*@[0-9]+|[A-Z][a-z]+[A-Z][a-zA-Z0-9]+)(?![A-Za-z0-9])",
        q,
    )
    items.extend(re.findall(r"(?<![A-Za-z0-9])\d+(?:\.\d+)?[KkMBb](?![A-Za-z0-9])", q))
    return [
        x.rstrip(".")
        for x in dict.fromkeys(items)
        if x.upper()
        not in (
            "PDF",
            "HOW",
            "THE",
            "TABLE",
            "FIGURE",
            "WHY",
            "WHAT",
            "WHICH",
            "ARE",
            "AND",
            "NOT",
            "YES",
            "CLOSED-BOOK",
            "OPEN-BOOK",
        )
        and (not "-" in x or any(c.isdigit() or c.isupper() for c in x))
    ]


def caveats(q):
    out = []
    if SCOPE.search(q):
        out.append("结论带有全称或因果判断。单个实验只能说明文中测试的条件。")
    if re.search(r"显著|significan", q, re.I):
        out.append("要写成统计显著，还需核对检验方法、样本量和不确定性。")
    if re.search(r"百分点|percentage points?", q, re.I):
        out.append("核对是相对变化还是百分点差，原文中的 % 不能自动换算。")
    return out


def unique(seq):
    return list(dict.fromkeys(seq))


def unmatched_terms(q, caption, row, column, asked):
    """Permit a literal equality label only for simple, accounted-for questions."""
    grounded = " ".join((caption, row, column, asked))
    known = set(surface(grounded).split())
    # A translated field may anchor a label. Unknown qualifiers stay visible.
    plain = clean(q)
    for cn, en in sorted(LEXICON.items(), key=lambda x: -len(x[0])):
        if has(en, grounded):
            plain = plain.replace(cn, " ")
    missing = []
    skip = set(
        "a about an are as at be by can did do does for from has have in is it of on paper report reported reports score table tab that the this to value was what with".split()
    )
    for word in surface(plain).split():
        if word in known or word in skip:
            continue
        if CJK.search(word):
            word = re.sub(
                "请问|文中|论文|报告|显示|给出|表格|是否|等于|对应|结果|数值|分数|写着|达到|模型|提到|[表是为的了吗呢在上有里出]",
                "",
                word,
            )
            if not word or word == "中" or word in grounded:
                continue
        missing.append(word)
    return unique(missing)


def supporting_paragraph(page, cap, cols):
    """Quote one contiguous paragraph which refers to this exact table and a named header."""
    from collections import defaultdict

    blocks = defaultdict(list)
    for i, line in enumerate(page.lines):
        blocks[line.block].append(i)
    proposals = []
    for ids in blocks.values():
        if any(i in ids for i in cap.ids) or not 2 <= len(ids) <= 36:
            continue
        raw = join_lines([page.lines[i] for i in ids])
        if not 74 <= len(raw) <= 1550 or cap.key not in refs(raw):
            continue
        matched = [x for x in cols[1:] if len(compact(x)) >= 3 and has(x, raw)]
        if not matched:
            continue
        signal = len(
            re.findall(
                r"\b(?:setting|given|without|where|denotes?|defined|conditions?|represents?|refers?|measured|using)\b|定义|表示|设置|条件",
                raw,
                re.I,
            )
        )
        if not signal:
            continue
        proposals.append(
            (
                len(matched) * 3 + min(signal, 3),
                -len(raw),
                dict(quote=raw, marks=mark(page, ids), matched=matched),
            )
        )
    return max(proposals, key=lambda x: x[:2])[2] if proposals else None


def table_evidence(page, q, table):
    t = table
    cap = t["caption"]
    ri, cj = t["ri"], t["cj"]
    show = t["show"]
    cols, data = t["cols"], t["rows"]
    row = data[show]
    excerpt = cap.text + "\n" + " | ".join(cols) + "\n" + " | ".join(row)
    marks = mark(page, [t["header"][cj]] if cj is not None else t["header"], "head")
    mentioned = t["allrows"]
    multiple = len(mentioned) > 1
    if multiple:
        # When both a base model and a variant were asked about, copying
        # just the line containing the proposed value would hide a conflict.
        excerpt = cap.text + "\n" + " | ".join(cols)
        prev = None
        for i in mentioned:
            if prev is not None and prev + 1 < i:
                excerpt += "\n[…]"
            excerpt += "\n" + " | ".join(data[i])
            marks += mark(page, [t["body"][i][0]], "head")
            if cj is not None:
                marks += mark(page, [t["body"][i][cj]], "line")
            prev = i
    if ri is not None:
        marks += mark(page, [t["body"][ri][0]], "head")
    if ri is not None and cj is not None:
        marks += mark(page, [t["body"][ri][cj]], "value")
    elif ri is not None:
        marks += mark(page, t["body"][ri][1:])
    alt = [(i, j) for i, j in t["values"] if (i, j) != (ri, cj)]
    marks += mark(page, [t["body"][i][j] for i, j in alt][:5], "other")
    if not marks:
        marks = mark(page, cap.ids, "line")
    state, label, title, note = (
        "incomplete",
        "还差条件",
        "先确认行名和列名",
        "表里的同一个数可能对应多个实验。",
    )
    gaps = caveats(q)
    stubs = [x for x in identifiers(q) if compact(x) not in compact(excerpt)]
    if stubs:
        gaps.insert(0, "表题和这行还没对应上 " + "、".join(stubs[:4]) + "。")
    asked = t["asked"]
    if ri is not None and cj is not None and len(asked) == 1 and not gaps and not COMPARE.search(q):
        extra = unmatched_terms(q, cap.text, row[0], cols[cj], asked[0])
        if extra:
            gaps.append("原表还没有对应上问题里的“" + "、".join(extra[:4]) + "”。请核对额外条件。")
    if ri is None:
        title = "还不能唯一确定这一行"
        note = "问题涉及多行，请逐行比对。" if t["allrows"] else "问题中的对象没有和行名一一对应。"
        if multiple and cj is not None:
            title = f"请分开看 {cols[cj]} 列的 {len(mentioned)} 行"
            note = (
                "问题涉及多行。"
                + "，".join(data[i][0] + " 为 " + data[i][cj] for i in mentioned[:3])
                + ("。" if len(mentioned) <= 3 else "，其余请看原表。")
            )
    elif cj is None:
        title = f"找到了 {row[0]}，还要选对列"
        note = "表头有 " + "、".join(cols[1:6]) + "。请核对问题采用的指标或实验条件。"
    else:
        value = row[cj]
        title = f"{cols[cj]} 列写的是 {value}"
        note = f"对应 {row[0]} 这一行。"
        state, label = "read", "原表读数"
        if value in ("-", "–", "—", "−", "N/A"):
            state, label, title, note = (
                "incomplete",
                "缺少读数",
                "这个位置没有给出数值",
                "N/A 或横线表示没有数值，不能按零计算。",
            )
        elif len(asked) == 1 and not COMPARE.search(q) and not gaps:
            val = asked[0]
            if numlit(value) == val:
                state, label = "match", "单元格相符"
            elif (val.endswith("%") != numlit(value).endswith("%")) or re.sub(
                r"[\d.,+\-−]", "", val
            ) != re.sub(r"[\d.,+\-−]", "", numlit(value)):
                state, label = "incomplete", "单位待核"
                note = f"问题写的是 {val}。请看表题或脚注是否规定了单位。"
            else:
                state, label = "different", "读数不同"
                note = f"问题写的是 {val}。原表在 {row[0]} 行、{cols[cj]} 列写的是 {value}。"
                if len(alt) == 1:
                    i, j = alt[0]
                    if i == ri:
                        note = f"{val} 在同一行的 {cols[j]} 列。"
                    elif j == cj:
                        note = f"{val} 在同一列的 {data[i][0]} 行。"
                    else:
                        note = f"{val} 在 {data[i][0]} 行、{cols[j]} 列。"
                elif len(alt) > 1:
                    note = (
                        f"{val} 还出现在 "
                        + "、".join(f"{data[i][0]} 行的 {cols[j]} 列" for i, j in alt[:3])
                        + "。"
                    )
                elif len(t["other"]) == 1:
                    other, name, col, val2 = t["other"][0]
                    note = f"{val2} 出现在{other} 的 {name} 行、{col} 列。请核对两张表的数据集。"
        elif len(asked) > 1:
            note = "问题里有多个数字。这里只定位到一个单元格。"
        elif COMPARE.search(q):
            note = "这里只给出单元格原值，比较关系或差值需要另算。"
    adjacent = None
    if state == "different" and not alt and len(t["other_cells"]) == 1:
        # Check the other table, not just the OCR string. Preserve conditions and the physical origin.
        a = t["other_cells"][0]
        more = mark(page, [a["cell"]], "other")
        marks.extend(more)
        marks.extend(mark(page, [a["subject"], a["field"]], "head"))
        adjacent = dict(
            tag=a["tag"],
            caption=a["caption"],
            columns=a["cols"],
            row=a["row"],
            column=a["col"],
            boxes=mark(page, a["legend"]),
            marks=more,
        )
        excerpt += (
            "\n[…]\n" + a["caption"] + "\n" + " | ".join(a["cols"]) + "\n" + " | ".join(a["row"])
        )
    # Display every row in a simple table, mark the referenced one and any literal decoys.
    return dict(
        kind="table",
        tag=cap.label,
        quote=excerpt,
        caption=cap.text,
        marks=marks,
        condition=supporting_paragraph(page, cap, cols),
        adjacent=adjacent,
        state=state,
        label=label,
        title=title,
        note=note,
        gaps=gaps,
        table=dict(
            columns=cols,
            rows=data,
            row=ri,
            col=cj,
            hits=t["values"],
            show=show,
            **({"mentioned": mentioned} if multiple else {}),
            origin=[
                [
                    mark(page, [i], "value")[0]["box"]
                    if i is not None and mark(page, [i])
                    else None
                    for i in rowids
                ]
                for rowids in [t["header"]] + t["body"]
            ],
        ),
    )


def value_gap(page, query, raw):
    out = []
    missing = tokens_missing(query, page.text)
    if missing:
        out.append("这一页没有提取到相同写法的 " + "、".join(missing[:5]) + "。")
    absent = [x for x in identifiers(query) if compact(x) not in compact(page.text)]
    if absent:
        out.append("这一页没有对应上 " + "、".join(absent[:4]) + "。")
    reference = refs(query)
    keys = set(c.key for c in captions(page))
    if reference - keys:
        out.append("这一页没有识别出指定的图题或表题。")
    if not out and raw:
        absent = tokens_missing(query, raw)
        if absent:
            out.append("数字在本页其他位置出现，当前摘录里没有 " + "、".join(absent[:4]) + "。")
    return out


def prose_window(page, query, chunk=None):
    # Score short, in-order PDF spans. Never cross a removed caption or splice a non-contiguous quote.
    lines = page.lines
    if not lines:
        return [], ""
    active = lexical(query)
    words = set(active)
    per = [set(lexical(z.text)) for z in lines]
    counts = Counter(t for x in per for t in x)
    weights = {
        w: math.log(1 + len(lines) / (counts[w] + 1)) * (1.75 if w[0].isdigit() else 1)
        for w in words
    }
    best = -1e6
    loc = (0, 1)
    caps = {i for cap in captions(page) for i in cap.ids}
    for i, z in enumerate(lines):
        if i in caps:
            continue
        covered = set()
        nch = 0
        for j in range(i, min(len(lines), i + 12)):
            if j in caps:
                break
            if j > i and abs(lines[j].box[1] - lines[j - 1].box[1]) > max(40, z.size * 3):
                break
            nch += len(lines[j].text) + 1
            if nch > 405 and j > i:
                break
            covered |= per[j] & words
            sc = sum(weights[w] for w in sorted(covered))
            if chunk and chunk.start <= i < chunk.end:
                sc += 1.65
            if re.search(r"[.!?。！？]\s*$", lines[j].text):
                sc += 0.7
            if i == 0 or re.search(r"[.!?。！？]\s*$", lines[i - 1].text) or z.text[:1].isupper():
                sc += 0.48
            if nch < 68:
                sc -= 1.9
            if any(NUMCELL.fullmatch(a.text) for a in lines[i : j + 1]):
                sc -= 2.6
            sc -= max(0, nch - 245) / 220 + 0.035 * (j - i)
            if sc > best:
                best = sc
                loc = (i, j + 1)
    a, b = loc
    # Finish a sentence across nearby lines. A wrapped column may contain a caption
    # between two fragments. Retain an explicit omission mark and both original boxes.
    parts = [list(range(a, b))]
    while b < len(lines) and sum(map(len, parts)) < 19:
        prev = lines[b - 1]
        if re.search(r"[.!?。！？][”\]）)]?$", prev.text):
            break
        if b in caps:
            end = b
            while end < len(lines) and end in caps:
                end += 1
            if end >= len(lines) or end - b > 12 or not lines[end].text[:1].islower():
                break
            if abs(prev.size - lines[end].size) > 1.6:
                break
            parts.append([end])
            b = end + 1
            continue
        if abs(prev.box[1] - lines[b].box[1]) > max(40, prev.size * 3):
            break
        if len(parts[-1]) and lines[b].block != prev.block and lines[b].text[:1].isupper():
            break
        parts[-1].append(b)
        b += 1
    fragments = [join_lines([lines[i] for i in r]) for r in parts]
    if len(parts) > 1:
        boundary = re.search(r"(?<=[a-z)])\.\s+(?=[A-Z])", fragments[-1])
        if boundary:
            fragments[-1] = fragments[-1][: boundary.start() + 1]
    return [i for r in parts for i in r], "\n[…]\n".join(fragments)


def page_evidence(page, q, search, chunk=None):
    if not page.lines:
        return dict(
            kind="image",
            tag="页面图像",
            quote="",
            caption="",
            marks=[],
            table=None,
            state="incomplete",
            label="需要看图",
            title="这一页没有可复制的文字",
            note="请放大原图核对图例、表头和读数。",
            gaps=["无法从图像自动核对数字或引用原句。"] + caveats(q),
        )
    caps = captions(page)
    grid = resolve(page, q, caps)
    if grid is not None:
        return table_evidence(page, q, grid)
    ask = refs(q)
    terms = set(lexical(search))

    def points(c):
        return 20 * int(c.key in ask) + len(terms & set(lexical(c.text)))

    cand = sorted(caps, key=lambda c: -points(c))
    cap = (
        cand[0] if cand and (points(cand[0]) >= 2 or (points(cand[0]) and len(cand) == 1)) else None
    )
    ids, window = prose_window(page, search, chunk)
    text = window
    marks = mark(page, ids)
    if cap:
        marks += mark(page, cap.ids, "head")
        text = cap.text + ("\n[…]\n" + window if window and window != cap.text else "")
    tag = cap.label if cap else "正文"
    kind = cap.kind if cap else "text"
    names = "、".join(x.label for x in cand[:4] if x.kind == "table")
    missing = value_gap(page, q, text)
    gaps = missing + caveats(q)
    state, label = "inspect", "请核对原文"
    title = "先看这段原文"
    note = "高亮处是相关段落。请核对实验对象、比较条件和作者的限定词。"
    if cap and cap.kind == "figure":
        title = f"对照{tag} 和作者的说明"
        note = "图注说明比较了什么。具体数值请看原图的坐标轴与图例。"
    if names and (kind == "table" or re.search(r"表|\btable\b|[A-Z]@\d+", q, re.I)):
        if len([x for x in cand if x.kind == "table"]) > 1 and not ask:
            state, label, title, note = (
                "incomplete",
                "还差条件",
                "同一页有多张表",
                "这里有" + names + "。请指定数据集或表号，再看对应的行和列。",
            )
        else:
            state, label, title, note = (
                "incomplete",
                "需要对照表头",
                "还不能把行名和列名配在一起",
                "请放大原表核对多级表头、行名与脚注。",
            )
    if missing and state == "inspect":
        state, label = "incomplete", "条件待核"
    return dict(
        kind=kind,
        tag=tag,
        quote=text,
        caption=cap.text if cap else "",
        marks=marks,
        table=None,
        state=state,
        label=label,
        title=title,
        note=note,
        gaps=gaps,
    )


def coverage(q, search, index, rows):
    doc = " ".join(p.text for p in index.pages)
    problems = []
    if not doc.strip():
        return ["整份 PDF 没有可复制的文字。数字和条件需要放大核对。"]
    absent = tokens_missing(q, doc)
    if absent:
        problems.append(
            "全文提取的文字里没有找到 " + "、".join(absent[:5]) + "。图像中的数值仍需手动检查。"
        )
    ids = [x for x in identifiers(q) if compact(x) not in compact(doc)]
    if ids:
        problems.append("全文提取的文字里没有找到 " + "、".join(ids[:4]) + "。")
    words = set(lexical(search))
    seen = set(lexical(doc))
    overlap = words & seen
    if len(words) >= 3 and len(overlap) <= max(1, len(words) // 4):
        problems.append("很少找到相同的字词。跨语言检索时请核对原文，试着加上原词或表号。")
    elif words and not overlap:
        problems.append("正文里没有匹配到问题中的关键词，页面仅供浏览。")
    return unique(problems)
