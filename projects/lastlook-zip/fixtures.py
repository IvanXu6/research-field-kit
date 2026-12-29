"""Original teaching materials. No project records, names or credentials."""
from __future__ import annotations

from io import BytesIO
from pathlib import Path
import json
import zipfile

from archive import SUMS, Snapshot, compare, digest, previews
from lastlook import page

HERE = Path(__file__).resolve().parent
FILE = "handoff.zip"

def pack(members: dict[str, bytes], day=1, comment=b"") -> bytes:
    out = BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.comment = comment
        for name, blob in members.items():
            info = zipfile.ZipInfo(name, (2026, 1, day, 12, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, blob)
    return out.getvalue()


def package(minutes: int, day=1) -> bytes:
    members = {
        "policy.json": ('{\n  "handoff_after_minutes": %d\n}\n' % minutes).encode(),
        "README.txt": b"Queue demo. Route to a human after the configured wait.\n",
    }
    members[SUMS] = "".join(f"{digest(b)}  {p}\n" for p, b in sorted(members.items())).encode()
    return pack(members, day=day)


def cases() -> dict[str, bytes]:
    return {"reviewed": package(20), "swapped": package(90), "repacked": package(20, day=2)}


def make_demo() -> str:
    variants = cases()
    baseline = Snapshot.from_bytes(FILE, variants["reviewed"])
    report = compare(None, baseline)
    demo = {}
    for name, data in variants.items():
        snap = Snapshot.from_bytes(FILE, data)
        diff = compare(baseline, snap)
        # The browser generates these three tiny, uncompressed examples in
        # memory. The public HTML contains only readable text and metadata.
        with zipfile.ZipFile(BytesIO(data)) as z:
            entries = [{"name": i.filename, "text": z.read(i).decode("utf-8"), "crc": i.CRC}
                       for i in z.infolist()]
            day = z.infolist()[0].date_time[2]
        demo[name] = {
            "entries": entries,
            "day": day,
            "report": diff,
            "views": previews(diff, baseline, snap),
            "minutes": json.loads(snap.files["policy.json"])["handoff_after_minutes"],
        }
    return page(report, previews(report, None, baseline), demo=demo)


def samples(root: Path) -> None:
    """Create the fictional input data only. Never replace an existing directory."""
    root.mkdir(parents=True, exist_ok=False)
    for name, data in cases().items():
        path = root / name / FILE
        path.parent.mkdir()
        with path.open("xb") as output:
            output.write(data)


def build(root: Path) -> None:
    """Regenerate only in a new destination."""
    root.mkdir(parents=True, exist_ok=False)
    samples(root / "sample")
    (root / "index.html").write_bytes(make_demo().encode("utf-8"))


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Rebuild authored examples in a fresh location")
    parser.add_argument("destination", type=Path)
    parser.add_argument("--samples-only", action="store_true", help="write three ZIP fixtures only")
    opts = parser.parse_args()
    if opts.destination.exists() or opts.destination.is_symlink():
        parser.error("Output already exists. Choose a new directory.")
    (samples if opts.samples_only else build)(opts.destination)
