"""Extract a rectangular area from an upright PDF. Coordinates are points from top left."""

from __future__ import annotations

import ctypes
import hashlib
import io
import math
import os
import statistics
import unicodedata
from dataclasses import dataclass
from pathlib import Path

import pypdfium2 as pdf
import pypdfium2.raw as pdfraw

SCALE = 3
LIMIT = 120 * 1024 * 1024
MAX_PIXELS = 18000000
MAX_CELLS = 2560


def compact(s):
    return "".join(unicodedata.normalize("NFKC", str(s)).replace("−", "-").split())


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_pdf(file):
    f = Path(file)
    if not f.is_file() or f.stat().st_size > LIMIT:
        raise ValueError("请选择不超过 120 MiB 的本机 PDF。")
    data = f.read_bytes()
    if not data.startswith(b"%PDF-"):
        raise ValueError("这个文件没有正常的 PDF 文件头。")
    return data


def open_pdf(data):
    if len(data) > LIMIT or not data.startswith(b"%PDF-"):
        raise ValueError("请选择不超过 120 MiB 的 PDF。")
    try:
        return pdf.PdfDocument(data)
    except Exception as e:
        raise ValueError("无法打开 PDF，请检查是否损坏或有密码。") from e


def get_page(doc, n):
    if not isinstance(n, int) or n < 1 or n > len(doc):
        raise ValueError(f"这份 PDF 有 {len(doc)} 页，请检查物理页码。")
    page = doc[n - 1]
    w, h = page.get_size()
    if not all(math.isfinite(v) and 10 <= v <= 14400 for v in [w, h]) or page.get_rotation() != 0:
        page.close()
        raise ValueError("请先用正常尺寸、方向为零的页面。旋转页需要先转正并另存。")
    return page


def checked_box(rect, width, height):
    if len(rect) != 4 or not all(isinstance(v, (int, float)) and math.isfinite(v) for v in rect):
        raise ValueError("需要四个有效坐标。")
    l, t, r, b = [round(float(v), 3) for v in rect]
    if not (
        0 <= l < r <= width + 0.001
        and 0 <= t < b <= height + 0.001
        and r - l >= 28
        and b - t >= 16
    ):
        raise ValueError("选区太小或超出原页，请重新框住一张表。")
    if (r - l) * (b - t) * SCALE**2 > MAX_PIXELS or max(r - l, b - t) * SCALE > 8400:
        raise ValueError("这一区域太大，请只框一张表。")
    return l, t, r, b


def png(im):
    f = io.BytesIO()
    im.save(f, format="PNG")
    return f.getvalue()


def preview(data, n):
    with open_pdf(data) as doc:
        page = get_page(doc, n)
        try:
            w, h = page.get_size()
            bitmap = page.render(scale=min(2, 1680 / max(w, h)))
            try:
                im = bitmap.to_pil().convert("RGB")
            finally:
                bitmap.close()
            return dict(pages=len(doc), page=n, size=[w, h], sha256=digest(data)), png(im)
        finally:
            page.close()


@dataclass(frozen=True)
class Glyph:
    ch: str
    box: tuple
    base: float
    size: float

    @property
    def x(self):
        return (self.box[0] + self.box[2]) / 2

    @property
    def y(self):
        return (self.box[1] + self.box[3]) / 2


def letters(page, crop):
    x0, y0, x1, y1 = crop
    left, _, _, top = page.get_bbox()
    tp = page.get_textpage()
    result = []
    seen = set()
    try:
        if tp.count_chars() > 150000:
            raise ValueError("本页文字对象过多，建议先将表格单独另存。")
        ox = ctypes.c_double()
        oy = ctypes.c_double()
        for i in range(tp.count_chars()):
            code = pdfraw.FPDFText_GetUnicode(tp, i)
            if not code or code > 0x10FFFF or 0xD800 <= code <= 0xDFFF:
                continue
            ch = chr(code)
            if ch.isspace() or unicodedata.category(ch) in {"Cc", "Cf"}:
                continue
            l, b, r, t = tp.get_charbox(i)
            box = (l - left, top - t, r - left, top - b)
            if not (x0 <= (l + r) / 2 - left < x1 and y0 <= top - (b + t) / 2 < y1):
                continue
            key = (ch, round(l, 1), round(t, 1))
            if key in seen:
                continue
            seen.add(key)
            ok = pdfraw.FPDFText_GetCharOrigin(tp, i, ctypes.byref(ox), ctypes.byref(oy))
            base = top - oy.value if ok else top - b
            size = pdfraw.FPDFText_GetFontSize(tp, i)
            if not 1 < size < 150:
                size = max(3, t - b)
            result.append(Glyph(ch, box, float(base), float(size)))
    finally:
        tp.close()
    return result


def lines(chars):
    """PDF baselines, not the ink centres of commas and decimal points."""
    out = []
    for g in sorted(chars, key=lambda g: (g.base, g.x)):
        if not out or abs(out[-1][0].base - g.base) > 0.31 * max(g.size, out[-1][0].size):
            out.append([g])
        else:
            out[-1].append(g)
    for row in out:
        row.sort(key=lambda g: g.box[0])
    return out


def word_line(row):
    if not row:
        return ""
    value = row[0].ch
    for a, b in zip(row, row[1:]):
        gap = b.box[0] - a.box[2]
        if gap > 0.22 * min(a.size, b.size):
            value += " "
        value += b.ch
    return value


def words(chars):
    return "\n".join(word_line(r) for r in lines(chars))


def boxof(group):
    return [
        min(g.box[0] for g in group),
        min(g.box[1] for g in group),
        max(g.box[2] for g in group),
        max(g.box[3] for g in group),
    ]


def attach(cells, chars):
    """Assign each glyph to the one rectangle containing its centre."""
    bins = [[] for _ in cells]
    by_band = {}
    for j, c in enumerate(cells):
        l, t, r, b = c["box"]
        for y in range(math.floor(t / 8), math.floor(b / 8) + 1):
            by_band.setdefault(y, []).append((l, t, r, b, j))
    outside = 0
    for g in chars:
        x, y = g.x, g.y
        for l, t, r, b, j in by_band.get(math.floor(y / 8), ()):
            if l <= x < r and t <= y < b:
                bins[j].append(g)
                break
        else:
            outside += 1
    return [dict(c, text=words(group)) for c, group in zip(cells, bins)], outside


@dataclass
class Crop:
    size: list
    roi: tuple
    image: object
    chars: list

    @property
    def pixels(self):
        return self.image.size

    def in_points(self, box):
        w, h = self.pixels
        l, t, r, b = self.roi
        x, y, X, Y = box
        return [
            round(l + x / w * (r - l), 4),
            round(t + y / h * (b - t), 4),
            round(l + X / w * (r - l), 4),
            round(t + Y / h * (b - t), 4),
        ]


def region(data, n, rect):
    with open_pdf(data) as doc:
        page = get_page(doc, n)
        try:
            w, h = page.get_size()
            roi = checked_box(rect, w, h)
            l, t, r, b = roi
            bitmap = page.render(scale=SCALE, crop=(l, max(0, h - b), max(0, w - r), t))
            try:
                image = bitmap.to_pil().convert("RGB")
            finally:
                bitmap.close()
            chars = letters(page, roi)
            if len(chars) > 40000:
                raise ValueError("这张表含有过多文字。请减小选区。")
            return Crop([w, h], roi, image, chars)
        finally:
            page.close()


def make_cell(row, col, box, rs=1, cs=1):
    return dict(
        row=int(row), col=int(col), rs=int(rs), cs=int(cs), box=[round(float(x), 4) for x in box]
    )


def as_cells(area, table):
    return [
        make_cell(c.row, c.col, area.in_points(c.box), c.row_span, c.col_span) for c in table.cells
    ]


def spacing(area):
    """Text-only grid. Modal line width and median gutter positions, no image features."""
    chunks = []
    for row in lines(area.chars):
        pieces = []
        for g in row:
            if not pieces or g.box[0] - pieces[-1][-1].box[2] > 0.69 * max(
                g.size, pieces[-1][-1].size
            ):
                pieces.append([g])
            else:
                pieces[-1].append(g)
        chunks.append([boxof(c) for c in pieces])
    if not chunks:
        return []
    ns = [len(r) for r in chunks if len(r) >= 2]
    k = max(set(ns), key=lambda a: (ns.count(a), a)) if ns else 1
    if k * len(chunks) > MAX_CELLS:
        raise ValueError("网格太密。")
    matched = [r for r in chunks if len(r) == k]
    l, t, r, b = area.roi
    gutters = [
        statistics.median((cells[j][2] + cells[j + 1][0]) / 2 for cells in matched)
        for j in range(k - 1)
    ]
    x = [l] + gutters + [r]
    y = (
        [t]
        + [(max(c[3] for c in a) + min(c[1] for c in b_)) / 2 for a, b_ in zip(chunks, chunks[1:])]
        + [b]
    )
    if not all(a < b for a, b in zip(y, y[1:])):
        raise ValueError("行基线交叉。")
    return [
        make_cell(i, j, [x0, y0, x1, y1])
        for i, (y0, y1) in enumerate(zip(y, y[1:]))
        for j, (x0, x1) in enumerate(zip(x, x[1:]))
    ]


class Models:
    def __init__(self, folder):
        self.folder = Path(folder).resolve()
        self.readers = {}

    def reader(self, ocr=False):
        if ocr not in self.readers:
            if not self.folder.is_dir():
                raise ValueError("未安装模型。请运行 install.py 或用 spacing。")
            os.environ["LYNXTSR_WEIGHTS"] = str(self.folder)
            import cv2

            cv2.setNumThreads(1)
            from lynxtsr import TableReader, WholeTableReader

            cls = WholeTableReader if ocr else TableReader
            self.readers[ocr] = cls(
                weights=str(self.folder), device="cpu", build="fp32", threads=2
            )
        return self.readers[ocr]


def ocr_cells(area, table):
    return [dict(c, text=table.text.get((c["row"], c["col"]), "")) for c in as_cells(area, table)]
