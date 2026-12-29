"""Review a selected scalar, not the semantic meaning of a cell."""

from __future__ import annotations

import re
import unicodedata

from grid import compact

NUMBER = re.compile(
    r"[+\-]?(?:(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.[0-9]+)?|\.[0-9]+)(?:[eE][+\-]?[0-9]+)?%?"
)


def normalized_number(raw):
    s = unicodedata.normalize("NFKC", str(raw)).strip().replace("−", "-")
    s = re.sub(r"(?<=,)[ \t]+(?=[0-9]{3}\b)", "", s)
    s = re.sub(r"[ \t]+%$", "%", s)
    return s if len(s) <= 150 and NUMBER.fullmatch(s) else None


def band_index(cells):
    index = {}
    for i, c in enumerate(cells):
        l, t, r, b = c["box"]
        for y in range(int(t // 10), int(b // 10) + 1):
            index.setdefault(y, []).append((i, l, t, r, b))
    return index


def owners(index, x, y):
    return [i for i, l, t, r, b in index.get(int(y // 10), ()) if l <= x < r and t <= y < b]


def same_grid(first, second):
    return len(first) == len(second) and all(
        (x["box"], x["row"], x["col"], x["rs"], x["cs"])
        == (y["box"], y["row"], y["col"], y["rs"], y["cs"])
        for x, y in zip(first, second)
    )


def fields(cells, chars, other):
    """No reference points or target values are supplied here."""
    main = band_index(cells)
    grid_d = {name: band_index(t) for name, t in other.items() if name != "ocr"}
    mapped = {name: [set() for _ in cells] for name in grid_d}
    for g in chars:
        if not g.ch.isdecimal():
            continue
        for i in owners(main, g.x, g.y):
            for name, idx in grid_d.items():
                k = owners(idx, g.x, g.y)
                mapped[name][i].add(k[0] if len(k) == 1 else -1)
    agrees = "ocr" in other and same_grid(cells, other["ocr"])
    results = []
    for i, c in enumerate(cells):
        merged = c["rs"] != 1 or c["cs"] != 1
        flags = {"format": merged or normalized_number(c["text"]) is None}
        if "ocr" in other:
            flags["ocr"] = bool(
                merged or not agrees or compact(c["text"]) != compact(other["ocr"][i]["text"])
            )
        for name, refs in mapped.items():
            j = next(iter(refs[i])) if len(refs[i]) == 1 else -1
            flags[name] = bool(
                merged or j < 0 or compact(c["text"]) != compact(other[name][j]["text"])
            )
        results.append(flags)
    return results
