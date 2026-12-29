"""Read the text layer and paint the same physical PDF page using PDFium."""

from __future__ import annotations
import io, math
import pypdfium2 as pdf
from pypdfium2 import raw
from PIL import ImageDraw
from retrieval import Line, Page, clean, join_lines


def screen(box, rot, bounds):
    """PDF coordinates are bottom up, the PNG is top down, after page rotation."""
    x, y, a, b = box
    left, bottom, right, top = bounds
    if rot == 90:
        return y - bottom, x - left, b - bottom, a - left
    if rot == 180:
        return right - a, y - bottom, right - x, b - bottom
    if rot == 270:
        return top - b, right - a, top - y, right - x
    return x - left, top - b, a - left, top - y


def read_page(doc, index):
    page = doc[index]
    try:
        width, height = page.get_size()
        if not all(math.isfinite(x) and x > 0 for x in (width, height)):
            raise ValueError("页面尺寸无效，请另存为标准 PDF。")
        rot, bounds = page.get_rotation(), page.get_bbox()
        text = page.get_textpage()
        total = text.count_chars()
        if total > 150000:
            raise ValueError("单页文字过多，请拆分页面。")
        lines = []
        letters = []
        rect = None
        size = 0.0
        paragraph = 0

        def flush():
            nonlocal letters, rect, size, paragraph
            s = clean("".join(letters))
            if s and rect:
                box = tuple(round(z, 2) for z in screen(rect, rot, bounds))
                if box[2] > 0 and box[3] > 0 and box[0] < width and box[1] < height:
                    if lines:
                        prev = lines[-1].box
                        if (
                            box[1] < prev[1] - size * 0.55
                            or box[1] > prev[3] + max(6, size * 0.87)
                            or (box[1] > prev[3] and abs(box[0] - prev[0]) > max(30, 2 * size))
                        ):
                            paragraph += 1
                    lines.append(Line(s, box, paragraph, round(size, 2)))
            letters = []
            rect = None
            size = 0.0

        # Use PDFium's character IDs throughout. A decoded string can have a
        # different length because of ligatures, inserted spaces and non-BMP text.
        for i in range(total):
            value = raw.FPDFText_GetUnicode(text, i)
            if value in (10, 13):
                flush()
                continue
            if not 0 < value <= 0x10FFFF or 0xD800 <= value <= 0xDFFF:
                continue
            char = chr(value)
            if char.isspace():
                if letters:
                    letters.append(" ")
                continue
            if value < 32:
                continue
            try:
                x, y, a, b = text.get_charbox(i)
            except pdf.PdfiumError:
                continue
            if not all(math.isfinite(z) for z in (x, y, a, b)):
                continue
            font = max(1.0, min(120.0, raw.FPDFText_GetFontSize(text, i)), b - y)
            if rect:
                gap = x - rect[2]
                # Keep distant cells distinct, even when PDFium inserted only a single space.
                if (
                    gap > 1.12 * max(size, font)
                    or y > rect[3] + 0.5 * font
                    or b < rect[1] - 0.5 * font
                ):
                    flush()
            if rect:
                rect = (min(x, rect[0]), min(y, rect[1]), max(a, rect[2]), max(b, rect[3]))
            else:
                rect = (x, y, a, b)
            size = max(size, font)
            letters.append(char)
        flush()
        return Page(width, height, lines, join_lines(lines))
    finally:
        page.close()


def raster(doc, index, longest=1540, marks=None):
    page = doc[index]
    try:
        edge = max(page.get_size())
        if not math.isfinite(edge) or edge <= 0:
            raise ValueError("页面尺寸无效。")
        bitmap = page.render(scale=longest / edge, draw_annots=False)
        try:
            im = bitmap.to_pil().convert("RGB")
        finally:
            bitmap.close()
    finally:
        page.close()
    if marks:
        draw = ImageDraw.Draw(im, "RGBA")
        for item in marks:
            x, y, r, b = item["box"]
            box = (x * im.width - 3, y * im.height - 3, r * im.width + 3, b * im.height + 3)
            draw.rounded_rectangle(
                box, 3, fill=(254, 200, 40, 60), outline=(166, 97, 11, 200), width=2
            )
    buffer = io.BytesIO()
    im.save(buffer, "PNG")
    return buffer.getvalue()
