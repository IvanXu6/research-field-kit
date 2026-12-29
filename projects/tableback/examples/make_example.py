"""Generate three original fixtures. No real experiment, private documents or remote fonts."""

import io
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
import pypdfium2

W, H = 600, 510
BOX = (48, 156, 552, 322)
DATA = [
    ("Keyword", "55.1", "27", "58.4", "42"),
    ("Rewrite", "63.8", "78", "63.8", "96"),
    ("Hybrid", "71.0", "84", "69.7", "103"),
    ("Rerank", "75.5", "131", "72.0", "145"),
]


def table(c, hidden=False):
    def word(x, y, text, size=11, bold=False, center=False):
        font = "Helvetica-Bold" if bold else "Helvetica"
        if center:
            x -= c.stringWidth(text, font, size) / 2
        t = c.beginText(x, H - y)
        t.setFont(font, size)
        t.setTextRenderMode(3 if hidden else 0)
        t.textOut(text)
        c.drawText(t)

    if not hidden:
        c.setFillColor(HexColor("#edf5f3"))
        c.rect(50, H - 262, 500, 26, stroke=0, fill=1)
        c.setStrokeColor(HexColor("#243e43"))
        for y, lw, x, w in (
            (158, 1, 50, 500),
            (183, 0.55, 184, 174),
            (183, 0.55, 366, 184),
            (210, 0.6, 50, 500),
            (318, 1, 50, 500),
        ):
            c.setLineWidth(lw)
            c.line(x, H - y, x + w, H - y)
        c.setFillColor(HexColor("#162c30"))
    for x, name in zip((272, 457), ("Archive", "Live")):
        word(x, 176, name, 12, True, True)
    word(62, 201, "Method", 11, True)
    for x, s in zip((230, 320, 414, 504), ("Recall (%)", "Time (ms)") * 2):
        word(x, 201, s, 10, True, True)
    for i, row in enumerate(DATA):
        y = 228 + i * 26
        word(62, y, row[0])
        for j, (x, s) in enumerate(zip((230, 320, 414, 504), row[1:])):
            word(x, y, "83.8" if hidden and (i, j) == (1, 2) else s, 12, False, True)


def picture():
    f = io.BytesIO()
    c = canvas.Canvas(f, pagesize=(W, H), invariant=1)
    table(c)
    c.showPage()
    c.save()
    l, t, r, b = BOX
    with pypdfium2.PdfDocument(f.getvalue()) as d:
        page = d[0]
        bm = page.render(scale=3, crop=(l, H - b, W - r, t))
        im = bm.to_pil().convert("RGB")
        bm.close()
        page.close()
    return ImageReader(im)


def generate(path):
    c = canvas.Canvas(str(path), pagesize=(W, H), invariant=1, pageCompression=1)
    c.setTitle("Two meanings of 63.8 | An entirely synthetic table")
    c.setAuthor("")
    c.setCreator("")
    img = picture()
    for i, case in enumerate(
        ["Native text", "Simulated OCR error", "Image-only table"], 1
    ):
        c.setFillColor(HexColor("#11685c"))
        c.setFont("Helvetica-Bold", 9)
        c.drawString(50, H - 49, "TABLEBACK    /    READING EXERCISE")
        c.drawRightString(550, H - 49, f"0{i}     {case}")
        c.setFillColor(HexColor("#172f32"))
        c.setFont("Times-Bold", 25)
        c.drawString(50, H - 93, "Which 63.8 belongs to the live run?")
        c.setFont("Helvetica", 11)
        c.drawString(
            50,
            H - 117,
            "Table 1. Synthetic search methods with two test sets. All numbers are invented.",
        )
        if i == 1:
            table(c)
        else:
            l, t, r, b = BOX
            c.drawImage(img, l, H - b, r - l, b - t)
            if i == 2:
                table(c, hidden=True)
        c.setFillColor(HexColor("#172f32"))
        c.setFont("Helvetica", 11)
        c.drawString(
            50,
            H - 350,
            "Recall is measured at five results. Time is the median latency per query in milliseconds.",
        )
        c.setFont("Helvetica-Bold", 11)
        c.drawString(
            50,
            H - 401,
            [
                "Find both cells that say 63.8 and mark the one under Live.",
                "The image says 63.8 but the hidden text says 83.8 in Rewrite / Live.",
                "Only the image survives inside the table. Try reading the pixels.",
            ][i - 1],
        )
        c.setFillColor(HexColor("#4a6868"))
        c.setFont("Helvetica", 9)
        c.drawString(
            50, H - 461, "Crop in points from the top left     48   156   552   322"
        )
        c.drawRightString(550, H - 461, "Teaching fixture   /   No research findings")
        c.showPage()
    c.save()


if __name__ == "__main__":
    generate(Path(__file__).with_name("two-values.pdf"))
