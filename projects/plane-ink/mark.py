"""Validate source bindings and redraw vectors on a fresh copy of the target."""

import io, json
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageDraw
from matching import transform, safe, estimate


def valid_track(rows, size):
    data = np.asarray(rows, dtype=float)
    if data.ndim != 2 or data.shape[1] != 2 or not 1 <= len(data) <= 1800:
        raise ValueError("标注点格式有误。")
    if not np.isfinite(data).all() or np.any(data < 0) or np.any(data >= size):
        raise ValueError("标注点不在照片内。")
    return data


def read_mark(source, meta):
    p = Path(source)
    if p.stat().st_size > 12 * 1024**2:
        raise ValueError("记录超过 12 MiB。")
    r = json.loads(p.read_bytes())
    if not isinstance(r, dict) or r.get("schema") != "plane-ink/1":
        raise ValueError("请选用隔空画导出的记录。")
    if any(r.get(k) != v for k, v in meta.items()):
        raise ValueError("这两张图的内容或先后顺序与记录不同。")
    try:
        tracks = r["tracks"]
        if not isinstance(tracks, list) or not 1 <= len(tracks) <= 160:
            raise ValueError("没有标记可导出，或标记数量超限。")
        points = [valid_track(x, r["sizes"][0]) for x in tracks]
        H = np.asarray(r["matrix"], dtype=float)
        if not safe(H, r["sizes"][0]):
            raise ValueError("变换矩阵无效。")
        if r["method"] == "manual":
            anchors = np.asarray(r["anchors"], dtype=float)
            if anchors.shape != (4, 4):
                raise ValueError("手工记录需四对点。")
            a = valid_track(anchors[:, :2], r["sizes"][0])
            b = valid_track(anchors[:, 2:], r["sizes"][1])
            for xy in [a, b]:
                if not cv2.isContourConvex(xy.astype(np.float32)):
                    raise ValueError("请按环绕顺序重新选择四对点。")
            H2 = estimate(a, b)
            if H2 is None or np.max(np.linalg.norm(transform(a, H) - b, axis=1)) > 0.1:
                raise ValueError("锚点和变换不一致。")
            H = H2
        elif r["method"] in ("sift", "xfeat"):
            pairs = np.asarray(r["matches"], dtype=float)
            if (
                pairs.ndim != 2
                or pairs.shape[1] != 4
                or not 12 <= len(pairs) <= 3000
                or not np.isfinite(pairs).all()
            ):
                raise ValueError("缺少匹配依据。")
            err = np.linalg.norm(transform(pairs[:, :2], H) - pairs[:, 2:], axis=1)
            if not np.all(err <= 4.05):
                raise ValueError("对应点和变换不一致。")
        else:
            raise ValueError("未知定位方式。")
        return H, points
    except (KeyError, TypeError, IndexError) as exc:
        raise ValueError("记录不完整。") from exc


def render(source, record_file, meta):
    H, strokes = read_mark(record_file, meta)
    image = Image.fromarray(source)
    width, height = image.size
    draw = ImageDraw.Draw(image)
    count = 0
    skipped = 0
    for row in strokes:
        xy = transform(row, H)
        if not np.isfinite(xy).all():
            raise ValueError("存在无法映射的点。")
        visible = ((xy >= 0) & (xy < np.array([width, height]))).all(1)
        skipped += int((~visible).sum())
        segment = []

        def paint(points):
            if not points:
                return
            d = max(2, round(width / 275))
            for fill, k in [("#fffef9", d + 3), ("#ee462a", d)]:
                if len(points) == 1:
                    x, y = points[0]
                    radius = max(9, round(width / 69)) + k / 2
                    draw.ellipse(
                        (x - radius, y - radius, x + radius, y + radius), outline=fill, width=k
                    )
                else:
                    draw.line(points, fill=fill, width=k, joint="curve")

        for (x, y), ok in zip(xy, visible):
            if ok:
                segment.append((float(x), float(y)))
                count += 1
            else:
                paint(segment)
                segment = []
        paint(segment)
    if not count:
        raise ValueError("标注全部落在第二张图外，未生成图片。")
    buf = io.BytesIO()
    image.save(buf, format="PNG")
    return buf.getvalue(), dict(
        strokes=len(strokes), visible_points=count, omitted_points=skipped, source_files_match=True
    )
