"""Follow explicit references in captions to a unique section heading in this PDF.
Extra locations are visible separately and never count toward the three-page ranking.
"""

from collections import defaultdict
import re
from retrieval import join_lines
from evidence import mark, identifiers
from table_cells import captions, refs, has, center

REF = re.compile(
    r"(?<!\w)(Appendix|Appendices|Section|Sec\.?|§|附录)\s+([A-Z](?:\.\d+){0,5}|\d+(?:\.\d+){1,5})(?![\w]|\.\d)",
    re.I,
)
HEADING = re.compile(r"^([A-Z](?:\.\d+){0,5}|\d+(?:\.\d+){1,5})\.?(?:\s+(.+))?$")


def headings(idx):
    if hasattr(idx, "sections"):
        return idx.sections
    known = defaultdict(list)
    for p, page in enumerate(idx.pages):
        for i, line in enumerate(page.lines):
            if len(line.text) > 92 or i + 1 >= len(page.lines):
                continue
            m = HEADING.fullmatch(line.text)
            if not m:
                continue
            no, title = m.groups()
            z = page.lines[i + 1]
            ids = [i]
            if not title:
                if z.block != line.block and abs(z.box[1] - line.box[1]) > 4:
                    continue
                title = z.text
                ids.append(i + 1)
            if (
                len(title) < 4
                or len(title) > 97
                or not title[0].isalpha()
                or title.endswith((".", "?", "!"))
            ):
                continue
            if title[0].isascii() and not title[0].isupper():
                continue
            if re.search(r"\.{3}|(?:^|\s)\d+$", title):
                continue
            known[no.upper()].append((p, ids, title))
    idx.sections = known
    return known


def inline_table(page, ids, q):
    """Read the caption and the literal row named in the query. Do not infer multi-level column names."""
    local = join_lines([page.lines[i] for i in ids])
    links = refs(local)
    local_caps = [c for c in captions(page) if c.key in links and c.kind == "table"]
    if len(local_caps) != 1:
        return None
    cap = local_caps[0]
    names = [w for w in identifiers(q) if len(w) > 3]
    if not names:
        return None
    rows = []
    for i, line in enumerate(page.lines):
        if (
            len(line.text) > 60
            or abs(page.lines[cap.ids[0]].box[1] - line.box[1]) > 0.4 * page.height
        ):
            continue
        if not any(has(w, line.text) for w in names):
            continue
        row = [
            j
            for j, v in enumerate(page.lines)
            if abs(center(v)[1] - center(line)[1]) < max(2.3, line.size * 0.34)
            and v.box[0] >= line.box[0] - 1
            and v.block == line.block
        ]
        row.sort(key=lambda j: page.lines[j].box[0])
        if (
            len(row) < 3
            or row[0] != i
            or sum(bool(re.search(r"\d", page.lines[j].text)) for j in row[1:]) < 2
        ):
            continue
        rows.append(row)
    if len(rows) != 1:
        return None
    row = rows[0]
    # Preserve rotated headers as printed. These often sit above the numeric row
    # in a different block. Never assign a value to an inferred column here.
    yy = page.lines[row[0]].box[1]
    boundary = max(
        [
            page.lines[c.ids[-1]].box[3]
            for c in captions(page)
            if c != cap and page.lines[c.ids[-1]].box[3] < yy
        ]
        + [yy - page.height * 0.44]
    )
    heading = []
    for i, a in enumerate(page.lines):
        x0, y0, x1, y1 = a.box
        if not boundary < y0 < yy or y1 > yy or (y1 - y0) < 1.7 * (x1 - x0) or len(a.text) < 3:
            continue
        if any(abs(center(a)[0] - center(page.lines[k])[0]) < 12 for k in row[1:]):
            heading.append(i)
    heading.sort(key=lambda i: page.lines[i].box[0])
    return dict(
        tag=cap.label,
        caption=cap.text,
        row=[page.lines[i].text for i in row],
        headers=[page.lines[i].text for i in heading],
        marks=mark(page, row, "line") + mark(page, heading + cap.ids, "head"),
    )


def followups(idx, p, hit, q):
    raw = hit.get("caption", "")
    if not raw:
        return []
    ids = list(dict.fromkeys(m[2].upper() for m in REF.finditer(raw)))
    links = []
    for no in ids[:4]:
        options = headings(idx).get(no, [])
        if len(options) != 1:
            continue
        to, head, title = options[0]
        if to == p:
            continue
        page = idx.pages[to]
        start = head[-1] + 1
        if start >= len(page.lines):
            continue
        body = []
        for k in range(start, min(len(page.lines), start + 15)):
            if page.lines[k].block != page.lines[start].block:
                break
            body.append(k)
        if not body:
            continue
        excerpt = join_lines([page.lines[k] for k in body])
        if len(excerpt) < 45:
            continue
        related = inline_table(page, body, q)
        shown = body[:6]
        quote = no + " " + title + "\n" + join_lines([page.lines[i] for i in shown])
        if len(shown) < len(body):
            quote += " […]"
        marks = mark(page, head, "head") + mark(page, shown)
        if related:
            quote += "\n[…]\n" + related["caption"] + "\n"
            if related["headers"]:
                quote += " · ".join(related["headers"]) + "\n"
            quote += " | ".join(related["row"])
            marks = related["marks"] + mark(page, head, "head") + mark(page, shown)
        links.append(
            dict(
                kind="reference",
                page=to + 1,
                section=no,
                tag="附录 " + no if no[0].isalpha() else "第 " + no + " 节",
                heading=title,
                quote=quote,
                referenced_by=hit["tag"],
                linked_table=related,
                marks=marks,
                cues=[],
                table=None,
                caption="",
            )
        )
    return links
