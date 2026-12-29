"""A per-reader, in-memory PDF session. No network calls and no file writes."""

from __future__ import annotations
from pathlib import Path
import hashlib, time
from retrieval import TextIndex, clean
from backend import pdf, raster
from launch import ROOT
from evidence import page_evidence, coverage
from bilingual import expand, CJK

MAX_BYTES = 96 * 1024 * 1024
MAX_PAGES = 400
MAX_CHARS = 600

MODES = {"text": "关键词和语义", "fast": "关键词"}


def preferred():
    return "text" if (ROOT / "assets/granite/onnx/model_quint8_avx2.onnx").is_file() else "fast"


DEFAULT = preferred()


class InputError(ValueError):
    pass


class Engines:
    def __init__(self):
        self.models = None

    def text(self):
        if self.models is None:
            from semantic import Granite

            self.models = Granite()
        return self.models


def quiet(*args):
    pass


def from_path(path):
    p = Path(path)
    if not p.is_file():
        raise InputError("请检查 PDF 文件路径。")
    if p.stat().st_size > MAX_BYTES:
        raise InputError("文件超过 96 MB，请先另存要查的章节。")
    return p.read_bytes()


def verify_question(q):
    if not isinstance(q, str) or not q.strip():
        raise InputError("请写一句要核对的结论或问题。")
    if len(q) > MAX_CHARS:
        raise InputError(f"请把问题缩短到 {MAX_CHARS} 字以内。")
    return clean(q)


class Reader:
    def __init__(self, engines, raw, name):
        self.engines = engines
        self.name = Path(name.replace("\\", "/")).name[:175]
        self.vec = None
        self.idx = None
        self.last = None
        if len(raw) > MAX_BYTES:
            raise InputError("文件超过 96 MB，请先另存要查的章节。")
        if not raw or b"%PDF-" not in raw[:1000]:
            raise InputError("文件没有 PDF 文件头。请换一份 PDF。")

        try:
            self.doc = pdf.PdfDocument(raw)
        except Exception as exc:
            raise InputError("无法解析 PDF。请使用无打开密码的有效文件。") from exc
        if not 1 <= len(self.doc) <= MAX_PAGES:
            self.close()
            raise InputError("每次支持 1 到 400 页。请先另存要查的章节。")
        self.fingerprint = hashlib.sha256(raw).hexdigest()
        self.title = clean(self.doc.get_metadata_value("Title") or "")[:160]
        self.n = len(self.doc)
        self.raw = raw

    def close(self):
        self.doc.close()
        self.idx = self.vec = self.raw = self.last = None

    def meta(self):
        return {
            "name": self.name,
            "title": self.title,
            "pages": self.n,
            "sha256": self.fingerprint,
            "bytes": len(self.raw),
        }

    def page_png(self, number, size=1540):
        if type(number) != int or not 1 <= number <= self.n:
            raise InputError("这个页码不在论文范围内。")
        return raster(self.doc, number - 1, min(2400, max(520, size)))

    def ask(self, q, mode=DEFAULT, translate=True, progress=quiet):
        q = verify_question(q)
        if mode not in MODES:
            raise InputError("没有这个检索模式。")
        t = time.perf_counter()
        progress("正在提取原文", 0, 0)
        if self.idx is None:
            self.idx = TextIndex(self.doc)
        idx = self.idx
        any_text = bool(idx.chunks)

        if not any_text:
            raise InputError("没有读到文字层。可按页码浏览原图或导出 PNG。搜索需要带文字层的 PDF。")
        sample = " ".join(p.text[:400] for p in idx.pages[:12])
        is_chinese = len(CJK.findall(sample)) > len(sample) * 0.12
        search, mt = expand(q) if translate and CJK.search(q) and not is_chinese else (q, "")
        notes = []
        empty = sum(not p.lines for p in idx.pages)
        if empty:
            notes.append(f"有 {empty} 页未提取到文字，只能手动翻到这些页。")
        dense = mode == "text"
        progress("正在比较问句和原文段落" if dense else "正在查找原词", 0, 0)
        m = self.engines.text() if dense else None
        ranks, picks, lex = idx.rank(search, m)
        method = "H" if dense else "B"
        if not lex and not dense:
            raise InputError("原文里未找到关键词。可换原词、试语义检索或手动翻页。")
        if not lex:
            notes.append("没有匹配的关键词。以下页码仅来自语义相近的段落。")
        progress("正在核对行名、列名和数字", 0, 0)
        hits = []
        for p in ranks[method][:3]:
            page = idx.pages[p]
            best = picks[p]
            hit = page_evidence(page, q, search, idx.chunks[best] if best is not None else None)
            from follow import followups

            hit["links"] = followups(idx, p, hit, q)
            hit["cues"] = []
            hit.update(
                page=p + 1,
                width=round(page.width, 3),
                height=round(page.height, 3),
                ranks={key: r.index(p) + 1 for key, r in ranks.items() if p in r},
            )
            hit["citation"] = f"{self.name} · PDF 第 {p + 1} 页 · {hit['tag']}" + (
                "\n" + hit["quote"] if hit["quote"] else ""
            )
            hits.append(hit)
        gaps = coverage(q, search, idx, hits)
        # Pages are candidates even if there is a literal match. A user decides the claim.
        result = dict(
            schema="page-proof/1",
            source=self.meta(),
            question=q,
            search=search,
            translation=mt,
            mode=mode,
            method=method,
            candidates=hits,
            document_gaps=gaps,
            notes=notes,
            rankings={k: [p + 1 for p in rank[:3]] for k, rank in ranks.items()},
            seconds=round(time.perf_counter() - t, 3),
            runtime="cpu",
            engine="granite-97m-r2+bm25" if dense else "bm25",
        )
        self.last = result
        progress("已找到候选页", 0, 0)
        return result
