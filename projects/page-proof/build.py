"""Build a deterministic source ZIP from a reviewed, explicit manifest."""

from pathlib import Path, PurePosixPath
import argparse
import hashlib
import json
import zipfile

ROOT = Path(__file__).resolve().parent


def build(destination):
    config = json.loads((ROOT / "release.json").read_bytes())
    project = config["id"]
    version = (ROOT / "VERSION").read_text("ascii").strip()
    slug = project + "-" + version
    dest = Path(destination) if destination else ROOT / "dist" / (slug + ".zip")
    dest.parent.mkdir(parents=True, exist_ok=True)
    paths = config["files"] + ["release.json"]
    if len(paths) != len(set(paths)):
        raise ValueError("Duplicate release entry")
    entries = []
    for name in sorted(paths):
        rel = PurePosixPath(name)
        src = ROOT / rel
        if (
            "\\" in name
            or ":" in name
            or rel.is_absolute()
            or ".." in rel.parts
            or src.is_symlink()
            or not src.resolve().is_relative_to(ROOT)
        ):
            raise ValueError(f"Invalid release entry {name}")
        if not src.is_file():
            raise FileNotFoundError(str(rel))
        body = src.read_bytes()
        if src.suffix in (
            ".py",
            ".md",
            ".html",
            ".js",
            ".json",
            ".css",
            ".svg",
            ".yaml",
            ".lock",
            ".txt",
            ".cmd",
        ):
            body = body.decode("utf8").replace("\r\n", "\n").encode("utf8")
        entries.append((name, body))
    checks = "".join(hashlib.sha256(b).hexdigest() + "  " + name + "\n" for name, b in entries)
    with zipfile.ZipFile(dest, "x", compression=zipfile.ZIP_STORED, allowZip64=False) as arc:
        for name, body in entries + [("SHA256SUMS", checks.encode("utf8"))]:
            item = zipfile.ZipInfo(project + "/" + name, (2024, 1, 1, 0, 0, 0))
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            arc.writestr(item, body)
    print(
        json.dumps(
            {
                "file": dest.name,
                "sha256": hashlib.sha256(dest.read_bytes()).hexdigest(),
                "version": version,
                "entries": len(entries) + 1,
            }
        )
    )


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--out", type=Path, help="New zip file. Existing files are never overwritten.")
    build(cli.parse_args().out)
