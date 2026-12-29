"""Load two local images without retaining their file names or EXIF in exports."""

import base64, hashlib, io, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError
from launch import ROOT


def read_one(file):
    path = Path(file)
    if not path.is_file() or path.stat().st_size > 28 * 1024**2:
        raise ValueError("请选择 28 MiB 以内的本地照片。")
    body = path.read_bytes()
    try:
        with Image.open(io.BytesIO(body)) as src:
            if src.format not in {"JPEG", "WEBP", "PNG"} or getattr(src, "n_frames", 1) != 1:
                raise ValueError("支持单张 JPEG、PNG 或 WebP 图片。")
            w, h = src.size
            if min(w, h) < 32 or w * h > 24_000_000 or max(w, h) > 10000:
                raise ValueError(
                    "每张图短边至少 32 像素，长边最多 10000 像素，总计至多 2400 万像素。"
                )
            image = ImageOps.exif_transpose(src).convert("RGBA")
            result = Image.new("RGB", image.size, "white")
            result.paste(image, mask=image.getchannel("A"))
            return np.array(result), hashlib.sha256(body).hexdigest()
    except (UnidentifiedImageError, Image.DecompressionBombError) as exc:
        raise ValueError("无法读取图片，请选择正常大小的静态照片。") from exc


def read_pair(left, right):
    images, checks = zip(read_one(left), read_one(right))
    return images, dict(
        schema="plane-ink/1", sha256=list(checks), sizes=[list(im.shape[1::-1]) for im in images]
    )


def display_image(array):
    # A fresh image created from pixels contains none of the original metadata.
    f = io.BytesIO()
    Image.fromarray(array).save(f, format="JPEG", quality=95, subsampling=0)
    return "data:image/jpeg;base64," + base64.b64encode(f.getvalue()).decode("ascii")


def standalone(image_pair, record):
    html = (ROOT / "manual.html").read_text("utf8")
    css = (ROOT / "app/lens.css").read_text("utf8")
    js = (ROOT / "app/lens.js").read_text("utf8")
    view = dict(record=record, images=[display_image(im) for im in image_pair])
    payload = json.dumps(view, allow_nan=False, ensure_ascii=False, separators=(",", ":")).replace(
        "<", r"\u003c"
    )
    for token, body in [
        ('<link rel="stylesheet" href="app/lens.css">', "<style>" + css + "</style>"),
        ('<script src="app/lens.js"></script>', "<script>" + js + "</script>"),
        (
            '<script id="bundle" type="application/json">null</script>',
            '<script id="bundle" type="application/json">' + payload + "</script>",
        ),
    ]:
        if html.count(token) != 1:
            raise ValueError("导出模板不完整，请检查 manual.html。")
        html = html.replace(token, body)
    return html.encode("utf8")
