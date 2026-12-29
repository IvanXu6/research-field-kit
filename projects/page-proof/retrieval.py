"""Local page retrieval. Candidate positions are 0-based inside Python only."""

from __future__ import annotations
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
import math, re, unicodedata


ROOT = Path(__file__).resolve().parent

SEGMENT_SIZE, OVERLAP = 850, 150
RRF_CONSTANT = 10
STOP = set(
    "a an the of in at for to on with and or by is are be was were as from what which how who whom can could would should than this that these those it its their they there when did do does has have had according based please following document paper give answer question show given".split()
)


def clean(s):
    return " ".join(unicodedata.normalize("NFKC", s).replace("\u00ad", "").split())


def lexical(s):
    tokens = []
    for w in re.findall(r"[a-z]+|\d+(?:\.\d+)?|[\u3400-\u9fff]+|[^\W\d_a-z]", clean(s).lower()):
        if w in STOP:
            continue
        if "\u3400" <= w[0] <= "\u9fff":
            tokens.extend(w[i : i + 2] for i in range(max(1, len(w) - 1)))
        else:
            if len(w) > 4 and w.endswith("s") and not w.endswith(("us", "ss", "is")):
                w = w[:-1]
            tokens.append(w)
    return tokens


@dataclass
class Line:
    text: str
    box: tuple
    block: int
    size: float


@dataclass
class Chunk:
    page: int
    start: int
    end: int
    text: str


@dataclass
class Page:
    width: float
    height: float
    lines: list[Line]
    text: str


def join_lines(lines):
    out = ""
    for line in lines:
        s = line.text
        if out.endswith("-") and len(out) >= 2 and out[-2].isalpha() and s[:1].islower():
            out = out[:-1] + s
        else:
            out += (" " if out else "") + s
    return out


def split(page, pos):
    start = 0
    while start < len(page.lines):
        end, size = start, 0
        while end < len(page.lines):
            n = len(page.lines[end].text) + 1
            if end > start and size + n > SEGMENT_SIZE:
                break
            end += 1
            size += n
        yield Chunk(pos, start, end, join_lines(page.lines[start:end]))
        if end >= len(page.lines):
            break
        shift, start2 = 0, end
        while start2 > start + 1 and shift + len(page.lines[start2 - 1].text) < OVERLAP:
            shift += len(page.lines[start2 - 1].text) + 1
            start2 -= 1
        start = start2


class BM25:
    def __init__(self, texts):
        data = [Counter(lexical(s)) for s in texts]
        df = Counter()
        lens = [sum(x.values()) for x in data]
        avg = sum(lens) / max(1, len(lens)) or 1
        self.postings = {}
        self.n = len(data)
        for item in data:
            df.update(item.keys())
        for i, row in enumerate(data):
            for word, n in row.items():
                w = math.log(1 + (len(data) - df[word] + 0.5) / (df[word] + 0.5))
                self.postings.setdefault(word, []).append(
                    (i, w * n * 2.5 / (n + 1.5 * (0.25 + 0.75 * lens[i] / avg)))
                )

    def scores(self, q):
        out = [0.0] * self.n
        for word in dict.fromkeys(lexical(q)):
            for i, w in self.postings.get(word, ()):
                out[i] += w
        return out


class TextIndex:
    def __init__(self, doc):
        from backend import read_page

        self.pages = []
        count = 0
        for i in range(len(doc)):
            page = read_page(doc, i)
            count += len(page.text)
            if count > 3000000:
                raise ValueError("正文过长。请拆出需要的章节再查。")
            self.pages.append(page)
        self.chunks = []
        self.ids = []
        for p, page in enumerate(self.pages):
            start = len(self.chunks)
            self.chunks.extend(split(page, p))
            self.ids.append(list(range(start, len(self.chunks))))
        self.bm = BM25([p.text for p in self.pages])
        self.cb = BM25([chunk.text for chunk in self.chunks])
        self.emb = None

    def rank(self, query, model=None):
        lex = self.bm.scores(query)
        local = self.cb.scores(query)
        available = [p for p, ids in enumerate(self.ids) if ids]

        def ranked(scores):
            return sorted(available, key=lambda p: (-scores[p], p))

        ranks = {"B": [p for p in ranked(lex) if lex[p] > 0]}
        target = local
        if model is not None:
            if self.emb is None:
                self.emb = model.embed([s.text for s in self.chunks])
            target = (self.emb @ model.embed([query])[0]).tolist()
            scores = [max((target[k] for k in ids), default=-math.inf) for ids in self.ids]
            ranks["E"] = ranked(scores)
            signals = [ranks["E"]]
            if max(lex) > 0:
                signals.append(ranks["B"])
            points = Counter()
            for signal in signals:
                for position, p in enumerate(signal, 1):
                    if signal is ranks["B"] and lex[p] == 0:
                        continue
                    points[p] += 1 / (RRF_CONSTANT + position)
            ranks["H"] = sorted(available, key=lambda p: (-points[p], -scores[p], p))
            if not ranks["B"]:
                del ranks["B"]
        pick = [max(ids, key=lambda k: target[k]) if ids else None for ids in self.ids]
        return ranks, pick, max(lex)
