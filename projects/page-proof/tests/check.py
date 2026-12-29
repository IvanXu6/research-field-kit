"""Black-box smoke tests in a different directory. Needs no online service."""

import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "examples"))
from generate import build, document, block


def cli(cwd, *args, status=0):
    call = subprocess.run(
        [sys.executable, "-I", "-B", "-X", "utf8", str(ROOT / "run.py"), *map(str, args)],
        cwd=cwd,
        capture_output=True,
        timeout=180,
    )
    assert call.returncode == status, (
        args,
        call.returncode,
        call.stderr.decode("utf8", "replace")[-500:],
    )
    return json.loads(call.stdout or call.stderr)


def test(full):
    parent = ROOT / ".work"
    parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=parent, prefix="check-") as td:
        d = Path(td)
        src = d / "练习 样本.pdf"
        src.write_bytes((ROOT / "examples/report.pdf").read_bytes())
        assert src.read_bytes() == build()
        result = cli(
            d,
            "find",
            src,
            "-q",
            "表 1 里，Ferry 的 Cold 是 88.4% 吗？",
            "--out",
            "query.json",
            "--png",
            "row.png",
        )
        h = result["candidates"][0]
        assert h["page"] == 2 and h["state"] == "different" and "76.2%" in h["quote"]
        assert len(h["table"]["hits"]) == 2 and (d / "row.png").read_bytes().startswith(b"\x89PNG")
        for q, state in [
            ("Table 1 Ferry Warm 88.4%", "match"),
            ("Table 1 Quay Warm 0%", "incomplete"),
            ("Table 1 Ferry Warm 88.4% for mobile visitors?", "read"),
        ]:
            hit = cli(d, "find", src, "-q", q)["candidates"][0]
            assert hit["state"] == state and (state != "read" or hit["gaps"])
        c = cli(
            d,
            "add",
            src,
            "--record",
            "query.json",
            "--page",
            2,
            "--contains",
            "Retries were excluded",
            "--out",
            "fixed.json",
            "--png",
            "fixed.png",
        )
        assert c["candidates"] == result["candidates"] and len(c["manual_excerpts"]) == 1
        assert cli(d, "verify", src, "--record", "fixed.json")["excerpts_match"]
        cli(
            d,
            "add",
            src,
            "--record",
            "fixed.json",
            "--page",
            2,
            "--contains",
            "88.4%",
            "--out",
            "ambiguous.json",
            status=2,
        )
        assert not (d / "ambiguous.json").exists()
        c["manual_excerpts"][0]["quote"] = "All retries counted."
        (d / "edited.json").write_text(json.dumps(c), encoding="utf8")
        cli(d, "verify", src, "--record", "edited.json", status=2)
        (d / "other.pdf").write_bytes(src.read_bytes() + b"\n")
        cli(d, "verify", "other.pdf", "--record", "fixed.json", status=2)
        cli(d, "page", src, "--page", 6, status=2)
        cli(d, "page", src, "--page", 2, "--png", "row.png", status=2)
        (d / "drawing.pdf").write_bytes(document([block(55, 50, 40, 40, "0.3 0.4 0.5")]))
        assert not cli(d, "page", "drawing.pdf", "--page", 1, "--png", "drawing.png")["lines"]
        cli(d, "find", "drawing.pdf", "-q", "Hello", status=2)
        print(
            "text: exact row and 2 decoys, missing cell, extra condition, correction and replay OK"
        )
        print(
            "rejected: ambiguous quote, changed quote or file, invalid page, overwrite, no text layer"
        )
        if full:
            r = cli(
                d,
                "find",
                src,
                "--mode",
                "semantic",
                "-q",
                "结果能直接用于手机网络吗？",
                "--out",
                "semantic.json",
            )
            assert "E" in r["rankings"] and "B" not in r["rankings"]
            assert (
                r["candidates"][0]["page"] == 4 and "Mobile networks" in r["candidates"][0]["quote"]
            )
            assert cli(d, "verify", src, "--record", "semantic.json")["excerpts_match"]
            cli(d, "find", src, "-q", "结果能直接用于手机网络吗？", status=2)
            print("semantic: Chinese question -> page 4; no literal overlap; replay OK")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--full", action="store_true")
    test(p.parse_args().full)
