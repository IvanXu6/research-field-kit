"""Exercise the CLI as its consumer in a separate current directory."""

import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def cli(cwd, *args, status=0):
    p = subprocess.run(
        [sys.executable, "-I", "-B", str(ROOT / "run.py"), *map(str, args)],
        cwd=cwd,
        capture_output=True,
        timeout=240,
    )
    assert p.returncode == status, (p.returncode, p.stderr.decode("utf8", "replace")[-600:])
    return json.loads(p.stdout or p.stderr)


def test(full):
    parent = ROOT / ".work"
    parent.mkdir(exist_ok=True)
    video = ROOT / "examples" / "desk.mp4"
    with tempfile.TemporaryDirectory(dir=parent, prefix="cli-test-") as directory:
        d = Path(directory)
        clip = d / "手动.mp4"
        record = cli(
            d, "cut", video, "--start", 6, "--end", 11, "--out", clip, "--record", "note.json"
        )
        assert not record["clip"]["audio"] and record["clip"]["frames"] == 50
        assert cli(d, "verify", video, clip, "note.json")["files_match"]
        assert cli(d, "verify", video, video, "note.json", status=3)["files_match"] is False
        cli(d, "cut", video, "--start", 2, "--end", 1, "--out", "bad.mp4", status=2)
        assert not (d / "bad.mp4").exists()
        wrong = cli(d, "cut", clip, "--selection", "note.json", "--out", "wrong.mp4", status=2)
        assert "不同" in wrong["error"] and not (d / "wrong.mp4").exists()
        before = clip.read_bytes()
        cli(d, "cut", video, "--start", 1, "--end", 3, "--out", clip, status=2)
        assert clip.read_bytes() == before
        print("cut: 50 frames, silent; changed source, invalid interval and overwrite rejected")
        if full:
            result = cli(
                d, "find", video, "-q", "人数改成 15，保存后重开还在吗？", "--out", "hits.json"
            )
            assert result["candidates"] and result["candidates"][0]["qualified"]
            picked = result["candidates"][0]
            assert abs(picked["t"] - 17.6) < 1 and len(picked["trace"]) >= 4
            final = cli(
                d,
                "cut",
                video,
                "--selection",
                "hits.json",
                "--pick",
                1,
                "--out",
                "clip.mp4",
                "--record",
                "result.json",
            )
            assert (
                final["contains_all_steps"]
                and final["source"]["sha256"] == result["media"]["sha256"]
            )
            assert cli(d, "verify", video, "clip.mp4", "result.json")["files_match"]
            print(
                "find:",
                picked["t"],
                "seconds;",
                len(picked["trace"]),
                "frames to inspect;",
                final["clip"]["frames"],
                "output frames",
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--full", action="store_true")
    test(parser.parse_args().full)
