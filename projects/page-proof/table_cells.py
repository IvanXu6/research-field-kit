"""Small, conservative recognizer for simple scientific tables in native PDFs.

The recognizer never infers column names from a language model. It requires
a real nearby caption, a single-line header and two or more aligned rows.
"""

from __future__ import annotations
import re
from collections import defaultdict
from dataclasses import dataclass
from retrieval import clean, join_lines, lexical
from bilingual import hints

CAP = re.compile(
    r"^(Figure|Fig\.?|Table|Tab\.?|图|表)\s*([AS]?\d+[a-z]?(?:\.\d+)?)\s*[:.：—‒]\s*", re.I
)
NUMCELL = re.compile(
    r"^[~≈<>≤≥+−\-\s]*\d+(?:[.,]\d+)*(?:\s*±\s*\d+(?:\.\d+)?)?\s*(?:%|ms|s)?[*†‡↑↓]*$", re.I
)


def compact(s):
    return re.sub(r"[^a-z0-9\u3400-\u9fff]+", "", clean(s).lower())


def surface(s):
    text = re.sub(r"[^a-z0-9\u3400-\u9fff]+", " ", clean(s).lower()).strip()
    return re.sub(r"(?<=[a-z0-9])(?=[\u3400-\u9fff])|(?<=[\u3400-\u9fff])(?=[a-z0-9])", " ", text)


def has(needle, hay):
    if not needle:
        return False
    # Treat decimal points, hyphens and parentheses as separators but keep digit boundaries.
    return (" " + surface(needle) + " ") in (" " + surface(hay) + " ") or (
        " " + compact(needle) + " "
    ) in (" " + surface(hay) + " ")


def mentioned_rows(rows, query):
    # Ignore the base name embedded within a variant, but retain the base
    # name when it is also mentioned separately in the same question.
    text = surface(query)
    spans = []
    for i, row in enumerate(rows):
        if len(compact(row[0])) < 2:
            continue
        for name in {surface(row[0]), compact(row[0])}:
            for m in re.finditer(r"(?<!\S)" + re.escape(name) + r"(?!\S)", text):
                spans.append((i, *m.span()))
    return sorted(
        {
            i
            for i, a, b in spans
            if not any(c <= a and b <= d and d - c > b - a for _, c, d in spans)
        }
    )


def center(line):
    a, b, c, d = line.box
    return ((a + c) / 2, (b + d) / 2)


def numlit(s):
    return re.sub(r"\s+", "", clean(s)).lower().replace("−", "-")


def numbers(q):
    # Numbers in model names, table identifiers and reference numbers are not values.
    q = clean(q)
    q = re.sub(r"\b[A-Za-z][A-Za-z0-9_-]*\s*@\s*\d+", " ", q)
    q = re.sub(
        r"(?:table|tab\.?|figure|fig\.?|图|表)\s*[a-z]?\d+(?:\.\d+)?[a-z]?", " ", q, flags=re.I
    )
    q = re.sub(r"(?<![A-Za-z0-9])(?:[A-Za-z][A-Za-z0-9_]*[-.])+\d+(?:[.-][A-Za-z0-9]+)*", " ", q)
    return list(
        dict.fromkeys(
            numlit(m[0])
            for m in re.finditer(
                r"(?<![a-zA-Z0-9._])[-−+]?\d+(?:[.,]\d+)*(?:\s*%|\s*ms|\s*kg)?(?![a-zA-Z0-9_])", q
            )
        )
    )


def refs(q):
    return {
        ("table" if x[1].lower().startswith(("tab", "表")) else "figure", x[2].lower())
        for x in re.finditer(
            r"(Figure|Fig\.?|Table|Tab\.?|图|表)\s*([AS]?\d+[a-z]?(?:\.\d+)?)", q, re.I
        )
    }


@dataclass
class Caption:
    kind: str
    no: str
    ids: list
    text: str

    @property
    def label(self):
        return ("表 " if self.kind == "table" else "图 ") + self.no

    @property
    def key(self):
        return self.kind, self.no.lower()


def captions(page):
    out = []
    lines = page.lines
    for i, line in enumerate(lines):
        if not re.match(r"^(?:Figure|Fig\.?|Table|Tab\.?|图|表)", line.text, re.I):
            continue
        ids = [i]
        for j in range(i + 1, min(i + 10, len(lines))):
            if lines[j].block != line.block or CAP.match(lines[j].text):
                break
            ids.append(j)
        text = join_lines([lines[j] for j in ids])
        m = CAP.match(text)
        if m:
            kind = "table" if m[1].lower().startswith(("tab", "表")) else "figure"
            out.append(Caption(kind, m[2], ids, text))
    return out


def group_rows(page, ids):
    # Consecutive physical baselines, grouped before interpreting cells.
    lines = page.lines
    ordered = sorted(ids, key=lambda i: (center(lines[i])[1], lines[i].box[0]))
    groups = []
    for i in ordered:
        if not groups or abs(center(lines[i])[1] - center(lines[groups[-1][0]])[1]) > max(
            1.7, 0.32 * lines[i].size
        ):
            groups.append([])
        groups[-1].append(i)
    for row in groups:
        row.sort(key=lambda i: lines[i].box[0])
    return groups


def anchor_caption(page, head, tail, caps):
    lines = page.lines
    left = lines[tail[0]].box[0]
    right = lines[head[-1]].box[2]
    top = lines[head[-1]].box[1]
    bottom = lines[tail[0]].box[3]
    candidate = []
    for cap in caps:
        if cap.kind != "table":
            continue
        a = lines[cap.ids[0]].box
        b = lines[cap.ids[-1]].box
        distance = min(abs(a[1] - bottom), abs(b[3] - top))
        if distance < 48 and a[0] < right and a[2] > left:
            # Convention can be above or below. Require a shared column.
            if (min(a[2], right) - max(a[0], left)) / (right - left) < 0.45:
                continue
            candidate.append((distance, cap))
    if candidate:
        return min(candidate, key=lambda x: x[0])[1]


def tables(page, caps):
    lines = page.lines
    if not any(x.kind == "table" for x in caps):
        return []
    blocks = defaultdict(list)
    for i, line in enumerate(lines):
        blocks[line.block].append(i)
    # Also handle PDFs which put each table row in a separate block.
    spans = list(blocks.values()) + [list(range(len(lines)))]
    mid = page.width / 2
    spans.extend(
        [
            [i for i, z in enumerate(lines) if z.box[2] < mid + 3],
            [i for i, z in enumerate(lines) if z.box[0] > mid - 3],
        ]
    )
    out = {}
    for span in spans:
        if len(span) < 6:
            continue
        groups = group_rows(page, span)
        for ji, header in enumerate(groups):
            if not 2 <= len(header) <= 15:
                continue
            if any(NUMCELL.fullmatch(lines[i].text) or len(lines[i].text) > 55 for i in header):
                continue
            if any(
                c.box[2] > d.box[0] + 1
                for c, d in zip([lines[k] for k in header], [lines[k] for k in header[1:]])
            ):
                continue
            if ji + 2 >= len(groups):
                continue
            if (
                len(header) + 1 == len(groups[ji + 1])
                and lines[header[0]].box[0] > lines[groups[ji + 1][0]].box[2]
            ):
                header = [None] + header
            body = []
            prev = header
            for row in groups[ji + 1 :]:
                if len(row) != len(header):
                    break
                if center(lines[row[0]])[1] - center(lines[prev[-1]])[1] > max(
                    29, lines[prev[-1]].size * 2.65
                ):
                    break
                if (
                    header[0] is not None
                    and abs(lines[row[0]].box[0] - lines[header[0]].box[0]) > 34
                ):
                    break
                if NUMCELL.fullmatch(lines[row[0]].text) or len(lines[row[0]].text) > 75:
                    break
                ok = True
                for key, cell in zip(header[1:], row[1:]):
                    x = lines[key]
                    z = lines[cell]
                    distance = min(
                        abs(center(x)[0] - center(z)[0]),
                        abs(x.box[2] - z.box[2]),
                        abs(x.box[0] - z.box[0]),
                    )
                    if distance > 9 or not (
                        NUMCELL.fullmatch(z.text) or z.text in {"-", "–", "—", "−", "N/A"}
                    ):
                        ok = False
                        break
                if not ok:
                    break
                body.append(row)
                prev = row
            if len(body) < 2:
                continue
            cap = anchor_caption(page, header, body[-1], caps)
            if not cap:
                continue
            key = tuple(header)
            if key not in out or len(out[key][1]) < len(body):
                out[key] = (header, body, cap)

    # A full-width grid can also be detected inside one column of a two-column
    # page. Count it once when the half-page pass kept only a subset of its cells.
    def cells(item):
        head, rows, cap = item
        return {n for row in [head] + rows for n in row if n is not None}

    grids = list(out.values())
    return [
        g for g in grids if not any(g[2].ids == h[2].ids and cells(g) < cells(h) for h in grids)
    ]


def resolve(page, q, caps):
    lines = page.lines
    query = q + " " + " ".join(hints(q))
    ask = refs(q)
    vals = numbers(q)
    candidates = []
    for header, body, cap in tables(page, caps):
        if ask and cap.key not in ask:
            continue
        hdr = [lines[i].text if i is not None else "" for i in header]
        data = [[lines[i].text for i in row] for row in body]
        values = [
            (i, j)
            for i, row in enumerate(data)
            for j, x in enumerate(row)
            if j and numlit(x) in vals
        ]
        found_rows = mentioned_rows(data, query)
        found_cols = [j for j, s in enumerate(hdr) if j and len(compact(s)) > 1 and has(s, query)]
        if not (found_rows or values or found_cols or cap.key in ask):
            continue
        # Numeric values may locate a cell, but they never identify the intended subject.
        ri = found_rows[0] if len(found_rows) == 1 else None
        cj = found_cols[0] if len(found_cols) == 1 else None
        show = ri if ri is not None else (values[0][0] if values else 0)
        scope = set(lexical(cap.text)) & set(lexical(query))
        scope = {w for w in scope if not w.isdigit() and w not in {"table", "experiment", "result"}}
        weight = (
            8 * int(cap.key in ask) + 3 * len(found_rows) + 2 * len(found_cols) + 2 * len(scope)
        )
        candidates.append(
            (
                weight,
                dict(
                    caption=cap,
                    cols=hdr,
                    rows=data,
                    header=header,
                    body=body,
                    ri=ri,
                    cj=cj,
                    show=show,
                    values=values,
                    asked=vals,
                    allrows=found_rows,
                    allcols=found_cols,
                ),
            )
        )
    if not candidates:
        return None
    candidates.sort(key=lambda a: -a[0])
    if len(candidates) > 1 and candidates[0][0] == candidates[1][0]:
        return None
    best = candidates[0][1]
    best["other"] = [
        (t["caption"].label, t["rows"][i][0], t["cols"][j], t["rows"][i][j])
        for _, t in candidates[1:]
        for i, j in t["values"]
    ]
    best["other_cells"] = [
        dict(
            tag=t["caption"].label,
            caption=t["caption"].text,
            row=t["rows"][i],
            cols=t["cols"],
            col=j,
            cell=t["body"][i][j],
            field=t["header"][j],
            subject=t["body"][i][0],
            legend=t["caption"].ids,
        )
        for _, t in candidates[1:]
        for i, j in t["values"]
    ]
    return best
