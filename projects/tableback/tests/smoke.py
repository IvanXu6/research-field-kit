"""Runs from any working directory; fresh outputs live under the checkout during this test."""

import csv
import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
SAMPLE = HERE / "examples/two-values.pdf"
PY = HERE / ".venv/Scripts/python.exe"


def run(home, *args, fail=False):
    p = subprocess.run(
        [
            str(PY),
            "-I",
            "-B",
            "-X",
            "utf8",
            str(HERE / "run.py"),
            "--json",
            *map(str, args),
        ],
        cwd=home,
        capture_output=True,
        encoding="utf8",
        timeout=120,
    )
    result = json.loads(p.stdout)
    assert (p.returncode != 0) == fail and result["ok"] != fail, (
        args,
        p.stdout,
        p.stderr,
    )
    return result.get("data", result.get("error"))


def main(d):
    info = run(d, "doctor")
    assert info["fixture"] and info["engines"] and info["local_runtime"]
    out = d / "trial"
    page = run(d, "preview", SAMPLE, "--page", 2, "--out", "p.png")
    assert page["pages"] == 3 and page["size"] == [600.0, 510.0]
    run(d, "preview", SAMPLE, "--page", 8, "--out", "x.png", fail=True)
    crop = ["--box", 48, 156, 552, 322]

    def read(n, folder, mode=None, fail=False):
        return run(
            d,
            "extract",
            SAMPLE,
            "--page",
            n,
            *crop,
            "--out",
            folder,
            *(["--engine", mode] if mode else []),
            fail=fail,
        )

    basic = read(1, out)
    assert set(basic["files"]) == {p.name for p in out.iterdir()}
    run(d, "verify", SAMPLE, out / "record.json")
    q = run(d, "find", out / "record.json", "--value", "63.8")
    assert q["count"] == 2, q
    assert read(1, out, fail=True)["type"] == "FileExistsError"
    read(3, d / "scan", "spacing", True)
    assert not (d / "scan").exists()
    pdf = d / "changed.pdf"
    pdf.write_bytes(SAMPLE.read_bytes() + b"\n")
    run(d, "verify", pdf, out / "record.json", fail=True)
    r = json.loads((out / "record.json").read_bytes())
    r["cells"][0]["text"] = "altered"
    (d / "fake.json").write_text(json.dumps(r))
    run(d, "verify", SAMPLE, d / "fake.json", fail=True)
    print(
        "PASS",
        basic["engine"],
        "preview, two matches, replay, bad page, no overwrite, empty layer, changed PDF + record",
    )
    if "dual" in info["engines"]:
        rs = d / "dual"
        dual = read(2, rs, "dual")
        assert "R4C4" in dual["conflicts"]
        rec = json.loads((rs / "record.json").read_bytes())
        c = next(a for a in rec["cells"] if a["id"] == "R4C4")
        assert (c["text"], c["image_text"]) == ("83.8", "63.8")
        chosen = dict(
            id="R4C4",
            value="63.8",
            row="Rewrite",
            column="Live / Recall (%)",
            row_refs=["R4C1"],
            column_refs=["R1C4", "R2C4"],
            note="checked pixels",
        )
        rec["picks"] = [chosen]
        selected = d / "selected.json"
        selected.write_text(json.dumps(rec))
        replay = run(d, "verify", SAMPLE, selected)
        assert replay["manual_changes"] == 1 and not replay["interpretation_verified"]
        chosen["row_refs"] = ["R999C1"]
        selected.write_text(json.dumps(rec))
        run(d, "verify", SAMPLE, selected, fail=True)
        read(3, d / "image", "ocr")
        with (d / "image/matrix.csv").open("r", encoding="utf-8-sig", newline="") as f:
            assert list(csv.reader(f))[3][3] == "63.8"
        print("PASS dual and scan, conflict, editorial changes and invalid reference")
    else:
        print("SKIP optional image model")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix=".smoke-", dir=HERE) as folder:
        main(Path(folder))
