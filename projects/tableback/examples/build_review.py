"""Rebuild the no-install HTML from the sample with the optional image models."""

from pathlib import Path
import sys

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
import trace

pdf = (HERE / "examples/two-values.pdf").read_bytes()
record, pic = trace.extract(pdf, 2, [48, 156, 552, 322], "dual")
assert next(c for c in record["cells"] if c["id"] == "R4C4")["conflict"]
(HERE / "example.html").write_text(
    trace.review(record, pic, "R4C4", True), encoding="utf8", newline="\n"
)
