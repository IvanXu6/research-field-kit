"""Make a reproducible source archive from explicitly listed project files."""
from hashlib import sha256
from pathlib import Path
import argparse
import io
import zipfile


def build(base: Path, repo: str) -> bytes:
    members = (base / "release-files.txt").read_text("utf-8").splitlines()
    if not members or len(members) != len(set(m.casefold() for m in members)):
        raise ValueError("Missing or duplicate file in release manifest.")
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as archive:
        for name in sorted(members):
            p = base / name
            if (not name or "\\" in name or ":" in name or name.startswith("/")
                    or any(c in ("", ".", "..", ".env", ".git", "node_modules", "__pycache__") for c in name.split("/"))
                    or not p.is_file() or p.resolve(strict=True) != p or p.is_symlink()):
                raise ValueError("Invalid path: " + name)
            info = zipfile.ZipInfo(repo + "/" + name, (2026, 12, 29, 0, 0, 0))
            info.create_system = 3
            mode = 0o100755 if name.startswith("bin/") else 0o100644
            info.external_attr = mode << 16
            archive.writestr(info, p.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    return data.getvalue()


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    repo = "decision-witness"
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out", type=Path, default=root / "dist" / (repo + "-0.1.0.zip"))
    args = p.parse_args()
    payload = build(root, repo)
    target = args.out
    if target.suffix.lower() != ".zip":
        raise SystemExit("Choose a .zip path")
    target.parent.mkdir(exist_ok=True, parents=True)
    if target.exists() and target.read_bytes() != payload:
        raise SystemExit("Choose a new archive path. Existing file differs.")
    if not target.exists():
        with target.open("xb") as f:
            f.write(payload)
    print(sha256(payload).hexdigest(), target.name)
