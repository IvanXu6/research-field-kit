"""Small flat folders only. Anchors are portable location hints, not signatures."""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from difflib import SequenceMatcher
from hashlib import sha256
from math import log1p
from pathlib import Path
import os
import re
import stat
import unicodedata

SCHEMA = "passage-trail/v1"
MAX_FILES, MAX_FILE, MAX_BYTES = 512, 2_000_000, 12_000_000
MAX_ROWS, MAX_CHARS = 45_000, 8192
EXT = {".md", ".markdown", ".txt"}
BIDI = re.compile(r"[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]")
HAN = r"\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff"
TOKENS = re.compile(rf"[{HAN}]+|[^\W_{HAN}]+(?:[.'][^\W_{HAN}]+)*")
NUM = re.compile(r"(?<![A-Za-z0-9])[-+]?(?:\d+(?:[.,]\d+)*|\.\d+)(?:e[-+]?\d+)?%?", re.I)
IDENTIFIER = re.compile(r"(?i)(?<!\d)(10\.\d{4,9}/[-._;()/+:a-z0-9]+|(?:arxiv[: ]+|arxiv\.org/(?:abs|pdf)/)\d{4}\.\d{4,5}(?:v\d+)?)")
HEX = re.compile(r"[a-f0-9]{64}")


class TrailError(ValueError):
    pass


def canon(s: str) -> str:
    return unicodedata.normalize("NFC", s.replace("\r\n", "\n").replace("\r", "\n"))


def digest(s: str) -> str:
    return sha256(s.encode("utf-8")).hexdigest()


def terms(s: str):
    for m in TOKENS.finditer(unicodedata.normalize("NFKC", s).casefold()):
        t = m.group()
        if re.match(f"[{HAN}]", t):
            yield from t
            for j in range(len(t) - 1):
                yield t[j:j + 2]
        else:
            yield t


def identifiers(text: str) -> set[str]:
    ids = set()
    for raw in IDENTIFIER.findall(text.lower()):
        if raw.startswith("arxiv"):
            ids.add("arxiv:" + re.search(r"\d{4}\.\d{4,5}(?:v\d+)?", raw)[0])
        else:
            raw = raw.rstrip(".;:")
            while raw.endswith(")") and raw.count(")") > raw.count("("):
                raw = raw[:-1]
            ids.add(raw)
    return ids


def safe_name(name) -> bool:
    return (isinstance(name, str) and 1 <= len(name) <= 255
            and not name.startswith((".", "~")) and not BIDI.search(name)
            and not re.search(r'[/\\:<>"|?*]', name)
            and Path(name).suffix.lower() in EXT)


def validate(anchor: dict) -> dict:
    if not isinstance(anchor, dict) or anchor.get("schema") != SCHEMA:
        raise TrailError("需要 passage-trail/v1 格式的摘录。")
    if not safe_name(anchor.get("file")) or type(anchor.get("line")) is not int or not 1 <= anchor["line"] <= MAX_FILE:
        raise TrailError("摘录的文件名或行号不符合要求。")
    t = anchor.get("quote")
    if (not isinstance(t, str) or not 1 <= len(t) <= MAX_CHARS or t != canon(t).strip()
            or "\r" in t or "\n" in t or "\x00" in t or re.search(r"[\ud800-\udfff]", t + anchor["file"])):
        raise TrailError("摘录需要一行完整的正文。")
    for field in ("file_sha256", "context_sha256"):
        if not isinstance(anchor.get(field), str) or not HEX.fullmatch(anchor[field]):
            raise TrailError("摘录中缺少有效的文档或上下文摘要。")
    return anchor


@dataclass(frozen=True)
class Row:
    file: str
    line: int
    quote: str
    heading: str
    context: str

    def ref(self) -> dict:
        return {"file": self.file, "line": self.line, "heading": self.heading,
                "excerpt": self.quote[:320], "truncated": len(self.quote) > 320}


class Library:
    """Snapshot one explicit directory. No recursive traversal or user-supplied paths."""
    def __init__(self, root: str | Path):
        base = Path(root)
        if not base.is_dir() or self._link(base.lstat()):
            raise TrailError("请选择一个真实的本地文稿目录。")
        base = base.resolve(strict=True)
        self.hashes: dict[str, str] = {}
        self.rows: list[Row] = []
        self.index: dict[tuple[str, int], Row] = {}
        size = 0
        for p in sorted(base.iterdir(), key=lambda x: x.name):
            if not safe_name(p.name):
                continue
            st = p.lstat()
            if not stat.S_ISREG(st.st_mode) or self._link(st) or st.st_nlink != 1:
                continue
            if st.st_size > MAX_FILE or size + st.st_size > MAX_BYTES or len(self.hashes) >= MAX_FILES:
                raise TrailError("文库过大。请拆分为每批 512 份、单份 2 MB、合计 12 MB 以内。")
            if p.resolve(strict=True).parent != base:
                continue
            with p.open("rb") as f:
                if not os.path.samestat(os.fstat(f.fileno()), st):
                    raise TrailError("读取时文库有变化，请重试。")
                data = f.read(MAX_FILE + 1)
            if len(data) != st.st_size:
                raise TrailError("文件在读取时发生变化，请重试。")
            size += len(data)
            try:
                text = canon(data.decode("utf-8-sig"))
            except UnicodeError as exc:
                raise TrailError(f"{p.name} 需要转换为 UTF-8。") from exc
            if "\0" in text:
                raise TrailError(f"{p.name} 不是纯文本。")
            self.hashes[p.name] = digest(text)
            self._parse(p.name, text)
        self.total_bytes = size

    @staticmethod
    def _link(st):
        return stat.S_ISLNK(st.st_mode) or bool(getattr(st, "st_file_attributes", 0) & 0x400)

    def _parse(self, file, text):
        heading = ""
        lines = []
        for n, raw in enumerate(text.split("\n"), 1):
            s = raw.strip()
            if not s:
                continue
            if len(s) > MAX_CHARS or len(self.rows) + len(lines) >= MAX_ROWS:
                raise TrailError("正文过长。每行最多 8192 个字符，每批最多 45000 行。")
            if re.match(r"^#{1,6}\s+\S", s):
                heading = re.sub(r"^#+\s+", "", s)[:120]
            else:
                lines.append((n, s, heading))
        for i, (n, s, title) in enumerate(lines):
            prev = lines[i-1][1] if i else ""
            nxt = lines[i+1][1] if i+1 < len(lines) else ""
            row = Row(file, n, s, title, digest(title + "\n" + prev + "\n" + nxt))
            self.rows.append(row)
            self.index[file, n] = row

    def search(self, query: str, limit: int = 5) -> dict:
        """BM25 over lines. An explicit DOI or arXiv ID switches to exact ID lookup."""
        if not isinstance(query, str) or not 1 <= len(query.strip()) <= 600 or type(limit) is not int or not 1 <= limit <= 20:
            raise TrailError("检索词需在 1 到 600 字之间，条数需在 1 到 20 之间。")
        query = canon(query.strip())
        ids = identifiers(query)
        result = {"files": len(self.hashes), "rows": len(self.rows), "method": "identifier" if ids else "bm25"}
        if ids:
            hits = [r.ref() for r in self.rows if ids & identifiers(r.quote)]
        else:
            keys = set(terms(query))
            if not keys:
                raise TrailError("请提供能检索的字词、DOI 或 arXiv 编号。")
            df, partial, size = Counter(), [], 0
            for row in self.rows:
                bag = Counter(terms(row.quote))
                length = sum(bag.values())
                size += length
                sub = {k: bag[k] for k in bag.keys() & keys}
                if sub:
                    df.update(sub.keys())
                    partial.append((row, length, sub))
            total = len(self.rows)
            mean = (size or 1) / (total or 1)
            ranked = []
            for row, length, sub in partial:
                factor = 1.2 * (.25 + .75 * length / mean)
                score = sum(log1p((total - df[k] + .5) / (df[k] + .5)) * sub[k] * 2.2 / (sub[k] + factor)
                            for k in sorted(sub))
                ranked.append((round(score, 6), row))
            ranked.sort(key=lambda x: (-x[0], x[1].file, x[1].line))
            hits = [dict(r.ref(), score=s) for s, r in ranked[:limit]]
            return dict(result, count=len(ranked), hits=hits)
        return dict(result, count=len(hits), hits=hits[:limit])

    def pin(self, file: str, line: int) -> dict:
        if not safe_name(file) or type(line) is not int or (file, line) not in self.index:
            raise TrailError("没有这行正文。请根据检索结果选择文件名和行号。")
        r = self.index[file, line]
        return dict(schema=SCHEMA, file=file, line=line, quote=r.quote, file_sha256=self.hashes[file],
                    context_sha256=r.context)

    def verify(self, anchor: dict) -> dict:
        """Exact matches only. Language similarity never approves a revised claim."""
        a = validate(anchor)
        file, n, q = a["file"], a["line"], a["quote"]
        row = self.index.get((file, n))
        report = {"file": file, "old_line": n, "review": True, "old_numbers": NUM.findall(q)[:32]}

        def outcome(status, matches):
            return dict(report, status=status, count=len(matches), candidates=[r.ref() for r in matches[:5]])

        if self.hashes.get(file) == a["file_sha256"]:
            if not row or self.pin(file, n)["quote"] != q or row.context != a["context_sha256"]:
                return outcome("inconsistent_anchor", [])
            report["review"] = False
            return outcome("unchanged", [row])
        local = [r for r in self.rows if r.file == file]
        same = [r for r in local if r.quote == q]
        if len(same) > 1:
            return outcome("ambiguous", same)
        if same:
            r = same[0]
            report.update(new_line=r.line, context_equal=r.context == a["context_sha256"])
            if not report["context_equal"]:
                return outcome("context_changed", same)
            return outcome("moved" if r.line != n else "file_changed", same)
        elsewhere = [r for r in self.rows if r.file != file and r.quote == q]
        if elsewhere:
            return outcome("other_file" if len(elsewhere) == 1 else "ambiguous", elsewhere)
        if file not in self.hashes:
            return outcome("file_missing", [])

        # Bounded suggestions only; always include strong contextual evidence first.
        source = set(terms(q))
        nearby = []
        for r in local:
            shared = len(source.intersection(terms(r.quote))) if source else 0
            if shared or a["context_sha256"] == r.context:
                nearby.append((r.context == a["context_sha256"], shared, -abs(n-r.line), r))
        nearby.sort(key=lambda x: x[:3], reverse=True)
        similar = []
        for matched, _, _, r in nearby[:12]:
            value = SequenceMatcher(None, q[:1024], r.quote[:1024]).ratio()
            if value >= .48 or matched:
                similar.append((matched, value, r))
        if similar:
            similar.sort(key=lambda x: x[:2], reverse=True)
            report["candidate_numbers"] = NUM.findall(similar[0][2].quote)[:32]
            return outcome("possible_edit", [x[2] for x in similar])
        return outcome("quote_missing", [])
