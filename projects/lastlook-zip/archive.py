"""Inspect small ZIPs in memory. Never extract, import, or execute package members."""
from __future__ import annotations

from dataclasses import dataclass
from difflib import unified_diff
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
import stat
import unicodedata
import zipfile
import zlib

MIB = 1024 * 1024
MAX_ZIP = 32 * MIB
MAX_EXPANDED = 64 * MIB
MAX_ENTRIES = 512
SUMS = "SHA256SUMS.txt"
KINDS = ("added", "changed", "removed", "same")


class Problem(ValueError):
    """Invalid input or an unsafe delivery condition."""


def digest(data: bytes) -> str:
    return sha256(data).hexdigest()


def read_once(path: Path) -> bytes:
    if not path.is_file():
        raise Problem(f"Expected an ordinary file: {path.name}")
    with path.open("rb") as stream:
        data = stream.read(MAX_ZIP + 1)
    if len(data) > MAX_ZIP:
        raise Problem("Input exceeds the 32 MiB ZIP limit")
    return data


def path_key(name: str) -> str:
    # Use one interpretation of a relative path. Reject ambiguous names instead
    # of silently normalizing away two different entries in the review.
    parts = name.split("/")
    if (not name or len(name) > 512 or
            any(ch in '\\:*?"<>|' or unicodedata.category(ch) in {"Cc", "Cf"} for ch in name)
            or any(not s or s.endswith((" ", ".")) for s in parts)
            or any(re.fullmatch(r"(?i:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])", s.split(".")[0])
                   for s in parts)):
        raise Problem("Ambiguous or non-portable ZIP member name")
    return unicodedata.normalize("NFC", name).casefold()


@dataclass(frozen=True)
class Snapshot:
    name: str
    sha: str
    size: int
    files: dict[str, bytes]
    metadata_bytes: int

    @classmethod
    def from_bytes(cls, name: str, raw: bytes) -> Snapshot:
        if len(raw) > MAX_ZIP:
            raise Problem("Input exceeds the 32 MiB ZIP limit")
        files, seen, file_keys, dirs = {}, set(), set(), set()
        remaining = MAX_EXPANDED
        try:
            with zipfile.ZipFile(BytesIO(raw)) as z:
                if len(z.infolist()) > MAX_ENTRIES:
                    raise Problem("ZIP has over 512 entries")
                metadata = len(z.comment)
                for entry in z.infolist():
                    if entry.orig_filename != entry.filename or entry.flag_bits & 1:
                        raise Problem("Ambiguous name or encrypted entry")
                    is_dir = entry.is_dir()
                    path = entry.filename[:-1] if is_dir else entry.filename
                    key = path_key(path)
                    parents = {key[:k] for k, ch in enumerate(key) if ch == "/"}
                    if key in seen or parents & file_keys or (key in dirs and not is_dir):
                        raise Problem("Duplicate, aliased or overlapping paths")
                    seen.add(key)
                    dirs.update(parents)
                    metadata += len(entry.comment) + len(entry.extra)
                    mode = stat.S_IFMT(entry.external_attr >> 16)
                    if mode not in (0, stat.S_IFDIR if is_dir else stat.S_IFREG):
                        raise Problem("Unsupported link or special entry")
                    if is_dir:
                        if entry.file_size:
                            raise Problem("Unexpected bytes on a directory")
                        dirs.add(key)
                        continue
                    if entry.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
                        raise Problem("Expected ZIP Store or Deflate")
                    if entry.file_size > remaining:
                        raise Problem("Expanded data exceeds 64 MiB")
                    blob = z.read(entry)   # read to EOF also checks the ZIP CRC
                    if len(blob) != entry.file_size:
                        raise Problem("Member length mismatch")
                    remaining -= len(blob)
                    files[path] = blob
                    file_keys.add(key)
        except (zipfile.BadZipFile, NotImplementedError, RuntimeError, EOFError,
                zlib.error, UnicodeError) as exc:
            raise Problem("Invalid or unsupported ZIP") from exc
        if not files:
            raise Problem("No ordinary files in ZIP")
        return cls(name, digest(raw), len(raw), files, metadata)

    @classmethod
    def load(cls, path: Path) -> Snapshot:
        return cls.from_bytes(path.name, read_once(path))

    def manifest(self) -> dict:
        """Optional exact coverage of ordinary files by a root GNU-style list."""
        if SUMS not in self.files:
            return {"status": "absent", "checked": 0, "errors": []}
        data = self.files[SUMS]
        try:
            if len(data) > MIB:
                raise Problem("Checksum list too large")
            lines = data.decode("utf-8-sig").splitlines()
        except UnicodeError:
            return {"status": "invalid", "checked": 0, "errors": ["Non-UTF-8 checksum list"]}
        covered, errors, matched = set(), [], 0
        if len(lines) > MAX_ENTRIES:
            raise Problem("Too many entries in checksum list")
        for index, line in enumerate(lines, 1):
            match = re.fullmatch(r"([a-fA-F0-9]{64}) [ *](.+)", line)
            if not match:
                errors.append(f"Invalid checksum line {index}")
                continue
            claimed, path = match.groups()
            if path in covered or path == SUMS or path not in self.files:
                errors.append(f"Unexpected checksum line {index}")
                continue
            covered.add(path)
            if digest(self.files[path]) == claimed.lower():
                matched += 1
            else:
                errors.append(f"Checksum mismatch: {path}")
        errors += [f"Not in {SUMS}: {p}" for p in sorted(self.files.keys() - covered - {SUMS})]
        return {"status": "invalid" if errors else "valid", "checked": matched, "errors": errors}

    def summary(self) -> dict:
        return {"name": self.name, "sha256": self.sha, "size": self.size,
                "members": len(self.files), "manifest": self.manifest(),
                "comments_and_extras": self.metadata_bytes}


def describe(blob: bytes | None) -> dict | None:
    return None if blob is None else {"size": len(blob), "sha256": digest(blob)}


def compare(base: Snapshot | None, target: Snapshot, scope: dict | None = None) -> dict:
    """Review metadata is deliberately separate from any real approval."""
    before, after = base.files if base else {}, target.files
    entries = []
    counts = dict.fromkeys(KINDS, 0)
    for p in sorted(before.keys() | after.keys()):
        a, b = before.get(p), after.get(p)
        kind = "added" if a is None else "removed" if b is None else "same" if a == b else "changed"
        counts[kind] += 1
        entries.append({"path": p, "kind": kind, "old": describe(a), "new": describe(b)})
    summary = target.summary()
    blockers = summary["manifest"]["errors"].copy()
    if scope is not None:
        if not isinstance(scope, dict) or scope.keys() - set(KINDS[:3]):
            raise Problem("Scope must map added/changed/removed to lists")
        for kind in KINDS[:3]:
            allowed = scope.get(kind, [])
            if not isinstance(allowed, list) or not all(isinstance(s, str) for s in allowed):
                raise Problem("Scope values must be lists of paths")
            actual = {r["path"] for r in entries if r["kind"] == kind}
            blockers += [f"Unexpected {kind}: {p}" for p in sorted(actual - set(allowed))]
            blockers += [f"Missing {kind}: {p}" for p in sorted(set(allowed) - actual)]
    return {"format": "lastlook/1", "baseline": base.summary() if base else None,
            "candidate": summary, "counts": counts, "entries": entries,
            "scope": scope, "blockers": blockers,
            "state": "blocked" if blockers else "awaiting_review"}


def _visible_line(line: str) -> str:
    """Keep invisible formatting controls visible to the reviewer."""
    return "".join(f"\\u{ord(c):04x}" if unicodedata.category(c) in {"Cf", "Cc"} and c != "\t"
                   else c for c in line)


def preview(a: bytes, b: bytes) -> dict:
    # Bound both the diff algorithm and how much private text goes into a page.
    if max(len(a), len(b)) > 96 * 1024 or b"\0" in a or b"\0" in b:
        return {"reason": "二进制或大文件，请另行打开核对。"}
    try:
        old, new = a.decode("utf-8").splitlines(True), b.decode("utf-8").splitlines(True)
    except UnicodeError:
        return {"reason": "非 UTF-8 文本，请另行打开核对。"}
    if max(len(old), len(new)) > 1800 or any(len(x) > 1200 for x in old + new):
        return {"reason": "行数或行长超出预览上限。"}
    output = []
    for i, line in enumerate(unified_diff(old, new, n=2, lineterm="")):
        if i < 2:
            continue
        if len(output) == 80:
            return {"lines": output, "reason": "只展示前 80 行差异，请核对完整文件。"}
        if not line.startswith("@@"):
            if line.endswith("\r\n"):
                line = line[:-2] + " ↵CRLF"
            elif line.endswith("\n"):
                line = line[:-1]
            else:
                line += " ∅EOL"
        output.append(_visible_line(line))
    return {"lines": output} if output else {"reason": "空文件。核对路径及增删操作。"}


def previews(report: dict, base: Snapshot | None, target: Snapshot) -> dict:
    results, budget = {}, 512 * 1024
    for item in report["entries"]:
        if item["kind"] == "same":
            continue
        p = item["path"]
        if budget <= 0:
            results[p] = {"reason": "已到页面预览上限，请另行核对。"}
            continue
        view = preview(base.files.get(p, b"") if base else b"", target.files.get(p, b""))
        budget -= sum(len(s.encode("utf-8")) for s in view.get("lines", []))
        results[p] = view
    return results

