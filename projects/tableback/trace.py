"""A small, source-bound evidence format. No answer generation or PDF locator service."""

from __future__ import annotations

import base64
import csv
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import warnings
from pathlib import Path

import grid
from checks import normalized_number

HERE = Path(__file__).resolve().parent
VERSION = "1.0.0"
SCHEMA = "tableback/1"
MODELS = grid.Models(HERE / ".weights")
ENGINES = ("stream", "spacing", "dual", "ocr")


def png_uri(data):
    return "data:image/png;base64," + base64.b64encode(data).decode("ascii")


def overlap(a, b):
    l, t, r, u = a
    L, T, R, U = b
    i = max(0, min(r, R) - max(l, L)) * max(0, min(u, U) - max(t, T))
    return i / max((r - l) * (u - t) + (R - L) * (U - T) - i, 1e-8)


def stream_in_process(data, n, area):
    try:
        import camelot
    except ImportError as exc:
        raise ValueError(
            "还没装 Camelot。可改用文字间距，或运行 python install.py。"
        ) from exc
    h = area.size[1]
    l, t, r, b = area.roi
    with grid.open_pdf(data) as doc:
        page = grid.get_page(doc, n)
        try:
            left, low, right, high = page.get_bbox()
            if (
                max(abs(left), abs(low), abs(right - area.size[0]), abs(high - h))
                > 0.01
            ):
                raise ValueError("这个页面偏移了原点。请改用文字间距或图像识别。")
        finally:
            page.close()

    def corner(bb):
        return [float(bb[0]), h - float(bb[3]), float(bb[2]), h - float(bb[1])]

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        tables = camelot.read_pdf(
            io.BytesIO(data),
            pages=str(n),
            table_areas=[f"{l},{h - t},{r},{h - b}"],
            flavor="stream",
        )
    if not len(tables):
        return []
    target = max(tables, key=lambda x: overlap(area.roi, corner(x._bbox)))
    if overlap(area.roi, corner(target._bbox)) <= 0:
        return []
    values = target.data
    return [
        dict(
            **grid.make_cell(i, j, corner((c.x1, c.y1, c.x2, c.y2))), text=values[i][j]
        )
        for i, row in enumerate(target.cells)
        for j, c in enumerate(row)
    ]


def stream(data, n, area):
    """On Windows a native file handle can outlive Camelot's context.

    End the child before deleting its freshly scoped working folder.
    The source goes through a pipe. No file name or text is passed as a CLI argument.
    """
    with tempfile.TemporaryDirectory(prefix=".read-", dir=HERE) as d:
        env = dict(os.environ)
        for k in (
            "TMPDIR",
            "TEMP",
            "TMP",
            "HF_HOME",
            "XDG_CACHE_HOME",
            "OPENCV_TEMP_PATH",
        ):
            env[k] = d
        proc = subprocess.run(
            [
                sys.executable,
                "-I",
                "-B",
                "-X",
                "utf8",
                str(HERE / "stream_worker.py"),
                str(n),
                json.dumps(area.size),
                json.dumps(area.roi),
            ],
            cwd=d,
            env=env,
            input=data,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=120,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        if proc.returncode:
            raise ValueError(
                "Stream 未读完。请检查依赖、页面方向和表框，也可以换用文字间距。"
            )
        return json.loads(proc.stdout)


def cell_id(cell):
    return f"R{cell['row'] + 1}C{cell['col'] + 1}"


def extract(data, page, box, engine):
    if engine not in ENGINES:
        raise ValueError("请选择受支持的抽取方式。")
    area = grid.region(data, page, box)
    if not area.chars and engine != "ocr":
        raise ValueError(
            "选区没有可读文字。请确认已框住表格，扫描件可改用「只读图像」。"
        )
    alternate = None
    outside = None
    if engine == "spacing":
        raw, outside = grid.attach(grid.spacing(area), area.chars)
    elif engine == "stream":
        raw = stream(data, page, area)
    else:
        try:
            table = MODELS.reader(True).read(area.image)
        except (ImportError, FileNotFoundError, PermissionError) as exc:
            raise ValueError(
                "本地图像模型未就绪，请运行 python install.py --profile vision。"
            ) from exc
        image_read = grid.ocr_cells(area, table)
        if engine == "ocr":
            raw = image_read
        else:
            raw, outside = grid.attach(grid.as_cells(area, table), area.chars)
            alternate = image_read
    if not raw or not any(c["text"].strip() for c in raw):
        raise ValueError("未读出表格，请缩小选区或换一种方法。")
    if len(raw) > grid.MAX_CELLS or any(
        c["row"] + c["rs"] > grid.MAX_CELLS or c["col"] + c["cs"] > grid.MAX_CELLS
        for c in raw
    ):
        raise ValueError("格子太多，请先框一部分。")
    for i, c in enumerate(raw):
        c["id"] = cell_id(c)
        c["number"] = normalized_number(c["text"])
        if alternate is not None:
            c["image_text"] = alternate[i]["text"]
            c["conflict"] = grid.compact(c["text"]) != grid.compact(c["image_text"])
    if len({c["id"] for c in raw}) != len(raw):
        raise ValueError("有重叠的格号，请换一种方法。")
    picture = grid.png(area.image)
    src = dict(
        sha256=grid.digest(data),
        page=page,
        size=area.size,
        box=list(area.roi),
        unit="pt, top-left",
        dpi=grid.SCALE * 72,
        crop_sha256=grid.digest(picture),
    )
    result = dict(
        schema=SCHEMA,
        version=VERSION,
        source=src,
        engine=engine,
        cells=raw,
        unplaced_glyphs=outside,
        picks=[],
    )
    return result, picture


def safe_csv(text):
    """Spreadsheet imports may interpret cells as formulas, including leading whitespace."""
    s = str(text)
    trimmed = s.lstrip(" \t\r\n\v\f\u00a0\ufeff")
    if trimmed.startswith(
        ("=", "+", "-", "@", "＝", "＋", "－", "＠")
    ) and not re.fullmatch(r"[+-](?:\d+(?:\.\d+)?|\.\d+)%?", trimmed):
        return "'" + s
    return s


def matrix(record):
    raw = record["cells"]
    cols = max(c["col"] + c["cs"] for c in raw)
    rows = max(c["row"] + c["rs"] for c in raw)
    if rows * cols > 120000:
        raise ValueError("矩阵过大，请减小选区。")
    table = [[""] * cols for _ in range(rows)]
    for c in raw:
        table[c["row"]][c["col"]] = safe_csv(c["text"])
    out = io.StringIO(newline="")
    csv.writer(out).writerows(table)
    return out.getvalue().encode("utf-8-sig")


def html(payload):
    """Include the crop only. PDF content and local paths do not belong in a review file."""
    html_source = (HERE / "view.html").read_text(encoding="utf8")
    packed = json.dumps(
        payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    )
    packed = (
        packed.replace("<", r"\u003c").replace(">", r"\u003e").replace("&", r"\u0026")
    )
    return (
        html_source.replace("/*STYLE*/", (HERE / "view.css").read_text(encoding="utf8"))
        .replace("/*APP*/", (HERE / "view.js").read_text(encoding="utf8"))
        .replace("<!--PAYLOAD-->", packed, 1)
    )


def review(record, picture, active=None, example=False):
    return html(
        dict(record=record, picture=png_uri(picture), active=active, example=example)
    )


def write_extraction(out, record, picture):
    files = {
        "review.html": review(record, picture).encode("utf8"),
        "crop.png": picture,
        "record.json": (json.dumps(record, ensure_ascii=False, indent=2) + "\n").encode(
            "utf8"
        ),
        "matrix.csv": matrix(record),
    }
    out.mkdir(parents=True, exist_ok=False)
    for name, content in files.items():
        with (out / name).open("xb") as f:
            f.write(content)
    return list(files)


def load_record(path):
    p = Path(path)
    if p.stat().st_size > 32 * 1024**2:
        raise ValueError("记录太大。")
    rec = json.loads(p.read_bytes())
    if (
        not isinstance(rec, dict)
        or rec.get("schema") != SCHEMA
        or rec.get("engine") not in ENGINES
    ):
        raise ValueError("请给出 Tableback 的 JSON 文件。")
    if not isinstance(rec.get("source"), dict) or not isinstance(
        rec.get("cells"), list
    ):
        raise ValueError("缺少自动抽取记录。")
    return rec


def find(record, value):
    return [
        c for c in record["cells"] if grid.compact(c["text"]) == grid.compact(value)
    ]


def validate_picks(record):
    byid = {c["id"]: c for c in record["cells"]}
    picks = record.get("picks")
    if not isinstance(picks, list) or len(picks) > len(byid):
        raise ValueError("选格记录格式有误。")
    seen = set()
    for item in picks:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str):
            raise ValueError("记录没有可用格号。")
        key = item["id"]
        if key not in byid or key in seen:
            raise ValueError("找不到这一格，或有重复记录。")
        seen.add(key)
        if not all(
            isinstance(item.get(k), str) for k in ("value", "row", "column", "note")
        ):
            raise ValueError("核对文字不完整。")
        if not item["value"].strip():
            raise ValueError("核对值不能为空。")
        for k in ("row_refs", "column_refs"):
            links = item.get(k)
            if not isinstance(links, list) or any(
                not isinstance(i, str) or i not in byid for i in links
            ):
                raise ValueError("有标签引用了不存在的格子。")
    return len(picks), sum(v["value"] != byid[v["id"]]["text"] for v in picks)


def verify(data, record, source_only=False):
    """Check the local file, crop and machine output. Editorial decisions remain human."""
    src = record["source"]
    if grid.digest(data) != src.get("sha256"):
        raise ValueError("PDF 文件与记录中的版本不同。")
    if source_only:
        area = grid.region(data, src["page"], src["box"])
        if grid.digest(grid.png(area.image)) != src["crop_sha256"]:
            raise ValueError("选区渲染与原记录不同，请检查版本或字体。")
        return {"pdf": True, "crop": True, "machine": None, "picks_checked": False}
    rerun, pic = extract(data, src["page"], src["box"], record["engine"])
    if grid.digest(pic) != src.get("crop_sha256"):
        raise ValueError("选区渲染与原记录不同，请检查版本或字体。")
    if {k: v for k, v in rerun.items() if k != "picks"} != {
        k: v for k, v in record.items() if k != "picks"
    }:
        raise ValueError("重跑得到的格子或自动读数与记录不同。")
    n, changed = validate_picks(record)
    return dict(
        pdf=True,
        crop=True,
        machine=True,
        picks_checked="references only",
        picks=n,
        manual_changes=changed,
        interpretation_verified=False,
    )
