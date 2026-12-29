"""Read only the submitted video. All times are seconds from its first visible frame."""

from __future__ import annotations
from launch import sha
import math, contextlib
from pathlib import Path
from fractions import Fraction
import numpy as np, cv2, av

cv2.setNumThreads(1)
cv2.ocl.setUseOpenCL(False)
LIMIT = 850 * 1024 * 1024
SECONDS = 20 * 60


class UserError(ValueError):
    pass


class Stopped(Exception):
    pass


def silent(*_):
    pass


@contextlib.contextmanager
def opened(path):
    # A file object and a demuxer allow-list keep playlists, devices and network URLs out.
    path = Path(path)
    if not path.is_file():
        raise UserError("没有找到这段本机录像。")
    size = path.stat().st_size
    if not 0 < size <= LIMIT:
        raise UserError("请选一段不超过 850 MB 的录像。")
    with path.open("rb") as source:
        magic = source.read(80)
        source.seek(0)
        fmt = (
            "mov"
            if magic[4:8] in (b"ftyp", b"moov", b"wide", b"free", b"mdat")
            else "matroska"
            if magic.startswith(b"\x1aE\xdf\xa3")
            else "avi"
            if magic[:4] == b"RIFF" and magic[8:12] == b"AVI "
            else None
        )
        if not fmt:
            raise UserError("请选择 MP4、MOV、WebM、MKV 或 AVI 文件。")
        try:
            with av.open(
                source,
                mode="r",
                format=fmt,
                options={
                    "enable_drefs": "0",
                    "use_absolute_path": "0",
                    "protocol_whitelist": "file",
                },
            ) as c:
                if not len(c.streams.video):
                    raise UserError("这个文件没有可读取的视频画面。")
                s = c.streams.video[0]
                s.thread_count = 2
                if not (
                    15 < s.width <= 7680
                    and 15 < s.height <= 7680
                    and s.width * s.height <= 4096 * 2160
                ):
                    raise UserError("请将画面另存为 4K 或更小的分辨率。")
                yield c, s
        except (av.error.FFmpegError, EOFError) as err:
            raise UserError("无法读完这段视频。试试重新导出为 H.264 MP4。") from err


def describe(path):
    with opened(path) as (c, s):
        try:
            first = next(c.decode(s))
        except StopIteration:
            raise UserError("文件里没有可解码的画面。")
        off = first.pts if first.pts is not None else (s.start_time or 0)
        rotate = int(getattr(first, "rotation", 0) or 0) % 360
        w, h = (s.height, s.width) if rotate in (90, 270) else (s.width, s.height)
        length = float(s.duration * s.time_base) if s.duration else float(c.duration or 0) / 1e6
        if length > SECONDS + 1:
            raise UserError("每次最多分析 20 分钟，可以先截取相关的一段。")
        return dict(
            width=w,
            height=h,
            codec=s.codec_context.name,
            has_audio=bool(c.streams.audio),
            duration=round(length, 4),
            fps=round(float(s.average_rate or s.guessed_rate or 25), 5),
            rotate=rotate,
            origin_pts=off,
            bytes=Path(path).stat().st_size,
            ready_mp4=bool(
                s.codec_context.name == "h264"
                and c.format.name.startswith("mov")
                and s.codec_context.pix_fmt in ("yuv420p", "yuvj420p")
            ),
        )


def pixels(frame, info, long_side=None):
    w, h = frame.width, frame.height
    if long_side and max(w, h) > long_side:
        r = long_side / max(w, h)
        frame = frame.reformat(
            width=max(2, round(w * r)),
            height=max(2, round(h * r)),
            format="bgr24",
            interpolation="AREA",
        )
    im = frame.to_ndarray(format="bgr24")
    if info["rotate"]:
        im = np.ascontiguousarray(np.rot90(im, (info["rotate"] // 90) % 4))
    return im


def decode(path, info, start=0):
    with opened(path) as (c, s):
        if start > 1.5:
            try:
                c.seek(
                    max(0, info["origin_pts"] + int(max(0, start - 0.6) / s.time_base)),
                    stream=s,
                    backward=True,
                )
            except (av.error.FFmpegError, ValueError):
                pass
        last = -1
        for i, f in enumerate(c.decode(s)):
            t = (
                float((f.pts - info["origin_pts"]) * s.time_base)
                if f.pts is not None
                else i / max(1, info["fps"])
            )
            if t < 0 or t <= last:
                continue
            if t > SECONDS + 1:
                raise UserError("录像实际时长超过 20 分钟。")
            last = t
            yield t, f


def frame_at(path, info, t, side=1280):
    t = max(0, min(t, info["duration"]))
    chosen = None
    with contextlib.closing(decode(path, info, t)) as seq:
        for at, frame in seq:
            if at > t + 1e-4 and chosen:
                break
            chosen = (at, frame)
    if chosen is None:
        raise UserError("无法读取这个位置，请换个时间。")
    return round(chosen[0], 4), pixels(chosen[1], info, side)


def keyframes(path, info, times, side=1512):
    """Sample the source frame visible at each requested time, respecting VFR PTS."""
    times = sorted(times)
    if not times:
        return
    i = 0
    prior = None
    for t, f in decode(path, info):
        while i < len(times) and times[i] < t - 1e-5:
            at, frame = prior if prior else (t, f)
            yield i, round(at, 5), pixels(frame, info, side)
            i += 1
        if i >= len(times):
            return
        prior = t, f
    if prior:
        while i < len(times):
            yield i, round(prior[0], 5), pixels(prior[1], info, side)
            i += 1


def jpg(im, side=600, quality=84):
    if max(im.shape[:2]) > side:
        s = side / max(im.shape[:2])
        im = cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, quality])
    if not ok:
        raise UserError("无法生成预览。")
    return bytes(buf)


def diff_features(a, b):
    h, w = a.shape[:2]
    delta = cv2.absdiff(a, b)
    d = cv2.max(cv2.max(delta[:, :, 0], delta[:, :, 1]), delta[:, :, 2])
    hot = np.uint8(d > 32)
    pixel_count = cv2.countNonZero(hot)
    frac = pixel_count / (w * h)
    global_score = float(cv2.mean(d)[0] / 255)
    if pixel_count < 5:
        return frac, global_score, 0.0, []
    counts = hot.reshape(h // 16, 16, w // 16, 16).sum(axis=(1, 3))
    local = counts.max() / 256
    # Ignore compression noise, reward local clusters and downweight whole-window cuts.
    salience = float(
        (math.sqrt(local) * 0.58 + min(1, math.log1p(pixel_count / 15) / 5) * 0.42)
        / (1 + 1.9 * frac)
    )
    if counts.max() < 4:
        return frac, global_score, 0.0, []
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (11, 5))
    conn = cv2.dilate(hot, kernel)
    contours, _ = cv2.findContours(conn, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    regions = []
    for contour in sorted(contours, key=cv2.contourArea, reverse=True)[:64]:
        l, t, r, b = cv2.boundingRect(contour)
        r += l
        b += t
        value = cv2.countNonZero(hot[t:b, l:r])
        if value < 6:
            continue
        regions.append([value, [round(z / m, 4) for z, m in zip((l, t, r, b), (w, h, w, h))]])
    return frac, global_score, salience, [v[1] for v in sorted(regions, reverse=True)[:14]]


def sweep(path, info, progress=silent):
    last = None
    rows = []
    target = -1
    time_at = 0
    prev = 0.0
    hi = 512
    w, h = [
        max(16, 16 * round(i * hi / max(info["width"], info["height"]) / 16))
        for i in (info["width"], info["height"])
    ]
    total = info["duration"]
    for stamp, frame in decode(path, info):
        time_at = stamp
        if stamp + 1e-5 < target:
            continue
        target = stamp + 0.108
        im = pixels(frame, info, 640)
        im = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
        if last is not None:
            frac, global_score, strength, rois = diff_features(last, im)
            rows.append(
                dict(
                    t=round(stamp, 5),
                    prior=prev,
                    area=round(frac, 6),
                    power=round(strength, 5),
                    energy=round(global_score, 7),
                    regions=rois,
                )
            )
        last = im
        prev = round(stamp, 5)
        if not rows or len(rows) % 8 == 0:
            progress("寻找画面变化", stamp, total)
    if last is None:
        raise UserError("录像没有可读取的帧。")
    length = round(time_at + 1 / max(1, info["fps"]), 4)
    if not total or abs(total - length) > 0.55:
        info["duration"] = length
    if info["duration"] < 0.32:
        raise UserError("录像过短。请至少保留一次变化的前后画面。")
    return rows


def peaks(rows, duration):
    # Join quick bursts of typing or easing, keep settled states between adjacent actions.
    live = [v for v in rows if v["power"] >= 0.094 and v["regions"]]
    groups = []
    for v in live:
        if not groups or v["t"] - groups[-1][-1]["t"] > 0.36 or v["t"] - groups[-1][0]["t"] > 1.15:
            groups.append([])
        groups[-1].append(v)
    maxn = min(230, max(18, math.ceil(1.30 * duration)))
    ranked = []
    for group in groups:
        best = max(group, key=lambda x: x["power"])
        ranked.append({**best, "from_time": group[0]["prior"], "until": group[-1]["t"]})
    keep = []
    for z in sorted(ranked, key=lambda v: -v["power"]):
        if all(abs(q["t"] - z["t"]) > 0.4 for q in keep):
            keep.append(z)
        if len(keep) >= maxn:
            break
    keep.sort(key=lambda z: z["t"])
    for i, z in enumerate(keep):
        nxt = keep[i + 1]["t"] if i + 1 < len(keep) else duration
        z["sample"] = round(
            min(duration - 0.01, max(z["t"], min(z["until"] + 0.22, nxt - 0.09))), 5
        )
    return keep, len(ranked)


def export(path, info, start, end, destination, progress=silent, preview=False):
    """Encode visible frames only. Original audio, metadata and off-range frames stay out."""
    start, end = round(float(start), 4), round(float(end), 4)
    if not (0 <= start < end <= info["duration"] + 0.015 and end - start >= 0.25):
        raise UserError("请在原片范围内选择至少 0.25 秒。")
    if not preview and end - start > 180:
        raise UserError("每个证据片段最长 3 分钟。请缩短范围。")
    p = Path(destination)
    if p.exists():
        raise UserError("目标文件已存在，请换一个文件名。")
    fps = min(24 if preview else 30, max(8, round(info["fps"])))
    width, height = info["width"], info["height"]
    ratio = min(1.0, (1280 if preview else 2160) / max(width, height))
    w, h = [max(2, 2 * round(x * ratio / 2)) for x in (width, height)]
    total = math.ceil((end - start) * fps - 1e-6)
    n = 0
    prev = None
    first = None
    with av.open(str(p), mode="w", format="mp4", options={"movflags": "+faststart"}) as target:
        s = target.add_stream("libx264", rate=fps)
        s.width = w
        s.height = h
        s.pix_fmt = "yuv420p"
        s.thread_count = 2
        s.options = {
            "crf": "22" if preview else "17",
            "preset": "veryfast",
            "bf": "0",
            "g": str(fps * 2),
        }

        def emit(item):
            nonlocal n, first
            if first is None:
                first = item[0]
            raw = pixels(item[1], info)
            if raw.shape[1] != w or raw.shape[0] != h:
                raw = cv2.resize(raw, (w, h), interpolation=cv2.INTER_AREA)
            f = av.VideoFrame.from_ndarray(raw, format="bgr24")
            f.pts = n
            f.time_base = Fraction(1, fps)
            target.mux(s.encode(f))
            n += 1
            if n % fps == 0:
                progress("导出无声片段", n, total)

        with contextlib.closing(decode(path, info, start)) as seq:
            for t, f in seq:
                if t < start - 1e-5:
                    continue
                if t >= end - 1e-5:
                    break
                if prev:
                    while n < total and start + n / fps < t - 1e-5:
                        emit(prev)
                prev = t, f
                if n >= total:
                    break
        if not prev:
            raise UserError("选区里没有可读取的画面。请扩大范围。")
        while n < total:
            emit(prev)
        target.mux(s.encode(None))
    return dict(
        start=start,
        end=end,
        first_source=round(first, 5),
        last_source=round(prev[0], 5),
        frames=n,
        seconds=round(n / fps, 5),
        fps=fps,
        width=w,
        height=h,
        sha256=sha(p),
        audio=False,
    )
