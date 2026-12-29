"""CLI smoke and geometric checks on an original, fully reproducible image pair."""

import argparse, json, subprocess, sys, tempfile, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def cli(cwd, *args, status=0):
    p = subprocess.run(
        [sys.executable, "-I", "-B", "-X", "utf8", str(ROOT / "run.py"), *map(str, args)],
        cwd=cwd,
        capture_output=True,
        timeout=180,
    )
    assert p.returncode == status, (p.returncode, p.stderr.decode("utf8", "replace")[-450:])
    return json.loads(p.stdout or p.stderr)


def check(full):
    import numpy as np
    from PIL import Image

    sys.path.insert(0, str(ROOT / "examples"))
    from generate import ground_truth, pair

    parent = ROOT / ".work"
    parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=parent, prefix="cli-check-") as td:
        d = Path(td)
        a, b = [ROOT / "examples" / n for n in ["a.png", "b.png"]]
        for file, pixels in zip([a, b], pair()):
            with Image.open(file) as im:
                assert np.array_equal(np.asarray(im), pixels[:, :, ::-1])
        reference = ground_truth()
        grid = np.array([[x, y, 1] for y in (130, 310, 480) for x in (145, 450, 750)])

        def projected(H):
            q = grid @ H.T
            return q[:, :2] / q[:, 2:]

        for method in ["sift", "xfeat"] if full else ["sift"]:
            out = method + ".json"
            html = method + ".html"
            result = cli(
                d,
                "pair",
                a,
                b,
                "--method",
                method,
                "--point",
                750,
                336,
                "--html",
                html,
                "--out",
                out,
            )
            assert result["located"] and result["inside_image"] and result["inside_support"]
            assert "data:image/jpeg;base64," in (d / html).read_text("utf8")
            err = np.linalg.norm(
                projected(np.array(result["matrix"])) - projected(reference), axis=1
            )
            assert max(err) < 3
            mark = cli(d, "render", a, b, "--record", out, "--png", method + ".png")
            assert mark["visible_points"] == 1 and mark["source_files_match"]
            assert (
                hashlib.sha256((d / (method + ".png")).read_bytes()).hexdigest()
                == mark["png_sha256"]
            )
            print(
                method,
                result["support"],
                "/",
                result["pairs"],
                "inliers; max grid error",
                round(float(max(err)), 4),
                "pixels",
            )
            cli(d, "render", b, a, "--record", out, "--png", "wrong.png", status=2)
            assert not (d / "wrong.png").exists()
            cli(d, "pair", a, b, "--out", out, status=2)
        Image.new("RGB", (510, 490), "white").save(d / "平面.png")
        reject = cli(
            d,
            "pair",
            a,
            "平面.png",
            "--method",
            "xfeat" if full else "sift",
            "--html",
            "reject.html",
            status=3,
        )
        assert not reject["located"] and reject["matrix"] is None
        assert (d / "reject.html").exists()
        (d / "invalid.png").write_bytes(b"not an image")
        cli(d, "pair", a, "invalid.png", status=2)
        print("rejected reversed inputs, overwrite, blank target and invalid image")


if __name__ == "__main__":
    # Re-enter the local interpreter so that tests also work with isolated system Python.
    p = argparse.ArgumentParser()
    p.add_argument("--full", action="store_true")
    args = p.parse_args()
    v = ROOT / ".venv"
    if v.is_dir() and Path(sys.prefix).resolve() != v.resolve():
        import os

        exe = v / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
        raise SystemExit(
            subprocess.call(
                [str(exe), "-I", "-B", "-X", "utf8", str(Path(__file__).resolve()), *sys.argv[1:]]
            )
        )
    check(args.full)
