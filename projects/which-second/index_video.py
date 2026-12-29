"""Build event states from pixels only. No screenplay, mouse logs or metadata features."""

from pathlib import Path
import time
from launch import sha
from footage import describe, sweep, peaks, keyframes, jpg, silent, UserError
from perception import ScreenOCR


def observe(path, out, engine=None, uniform=False, progress=silent):
    path = Path(path)
    out = Path(out)
    out.mkdir(exist_ok=True, parents=True)
    t = time.perf_counter()
    info = describe(path)
    info.update(sha256=sha(path))
    if uniform:
        grid = [min(0.5, info["duration"] / 2)]
        while grid[-1] + 1 < info["duration"]:
            grid.append(round(grid[-1] + 1, 5))
        changes = []
        ranked = len(grid)
        rows = []
    else:
        rows = sweep(path, info, progress)
        changes, ranked = peaks(rows, info["duration"])
        grid = [0.0] + [v["sample"] for v in changes]
    scan = time.perf_counter()
    progress("读取画面文字", 0, len(grid))
    engine = engine or ScreenOCR()
    engine.reset()
    states = []
    try:
        for i, at, im in keyframes(path, info, grid):
            progress("读取画面文字", i, len(grid))
            fields = engine.scan(im)
            states.append({"id": i, "t": at, "items": fields})
            if not uniform:
                (out / f"{i}.jpg").write_bytes(jpg(im, 824, 88))
        if len(states) != len(grid):
            raise UserError("录像解码不完整，请检查文件。")
        data = dict(
            media=info,
            states=states,
            changes=changes,
            proposals=ranked,
            uniform=uniform,
            energy=[[x["t"], x["energy"]] for x in rows],
            stats=dict(
                decode=round(scan - t, 3),
                perception=round(time.perf_counter() - scan, 3),
                frames=engine.n_frames,
                reads=engine.n_rec,
                reused=engine.n_hit,
            ),
        )
    finally:
        engine.reset()
    progress("读取画面文字", len(grid), len(grid))
    return data
