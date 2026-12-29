"""Read local 8-bit class masks without guessing how a palette should decode."""
from __future__ import annotations

import hashlib
import io
import json
import re
import stat
import struct
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

MAX_BYTES = 24 * 1024 * 1024
MAX_PIXELS = 25_000_000
MAX_ITEMS = 4096
MAX_PAIRS = 4096


@dataclass(frozen=True)
class Raster:
    width: int
    height: int
    channels: int
    data: bytes
    digest: str
    decoder: str

    def at(self, x: int, y: int) -> int:
        if self.channels != 1 or not 0 <= x < self.width or not 0 <= y < self.height:
            raise ValueError(f'坐标超出灰度图，收到 ({x}, {y})，宽 {self.width} 高 {self.height}')
        return self.data[y * self.width + x]


def plain(path: Path, directory: bool = False) -> bool:
    """Refuse links and Windows reparse points, including junctions."""
    info = path.lstat()
    if getattr(info, 'st_file_attributes', 0) & getattr(stat, 'FILE_ATTRIBUTE_REPARSE_POINT', 1024):
        return False
    return stat.S_ISDIR(info.st_mode) if directory else stat.S_ISREG(info.st_mode)


def data_root(root: Path) -> Path:
    if not plain(root, directory=True):
        raise ValueError('数据根目录必须是普通目录。')
    return root.resolve(strict=True)


def inside(root: Path, relative: str) -> Path:
    if not isinstance(relative, str) or len(relative) > 1024:
        raise ValueError('请填相对路径。')
    if re.search(r'[\x00-\x1f\\:*?"<>|]', relative):
        raise ValueError('路径使用正斜杠分隔，不接受网址、驱动器名或控制字符。')
    parts = relative.split('/')
    current = root
    for i, part in enumerate(parts):
        if not part or part in ('.', '..') or part.rstrip(' .') != part:
            raise ValueError('路径里不要写空段、点或上级目录。')
        current /= part
        if not plain(current, directory=i + 1 < len(parts)):
            raise ValueError('只能读根目录内的普通文件和目录。')
    if not current.resolve(strict=True).is_relative_to(root):
        raise ValueError('路径超出数据目录。')
    return current


def read_bytes(path: Path) -> bytes:
    if not plain(path) or path.stat().st_size > MAX_BYTES:
        raise ValueError('请选择不超过 24 MiB 的普通文件。')
    with path.open('rb') as handle:
        payload = handle.read(MAX_BYTES + 1)
    if not payload or len(payload) > MAX_BYTES:
        raise ValueError('文件为空或超过 24 MiB。')
    return payload


def read_json(path: Path):
    def pairs(data):
        obj = {}
        for k, v in data:
            if k in obj:
                raise ValueError('JSON 键重复，无法确定使用哪一项。')
            obj[k] = v
        return obj
    return json.loads(read_bytes(path).decode('utf-8-sig'), object_pairs_hook=pairs)


def dimensions(w, h):
    if min(w, h) <= 0 or w * h > MAX_PIXELS:
        raise ValueError('图像尺寸无效或超过 2500 万像素。')


def plain_pnm(payload: bytes, channels: int):
    # Deliberately narrow plain Netpbm subset. Never rescale a stored label ID.
    text = re.sub(rb'#[^\n\r]*', b'', payload)
    it = (part.group() for part in re.finditer(rb'\S+', text))
    if next(it, b'') != (b'P2' if channels == 1 else b'P3'):
        raise ValueError('请使用纯文本 P2 灰度图或 P3 彩图。')

    def number():
        v = next(it, b'')
        if not re.fullmatch(rb'[0-9]{1,8}', v):
            raise ValueError('Netpbm 文件缺少有效的十进制数。')
        return int(v)

    width, height, maximum = number(), number(), number()
    dimensions(width, height)
    if maximum != 255:
        raise ValueError('本工具只读最大值 255 的 P2/P3，不拉伸编号。')
    values = bytearray()
    for _ in range(width * height * channels):
        value = number()
        if value > 255:
            raise ValueError('有数值超过 255。')
        values.append(value)
    if next(it, None) is not None:
        raise ValueError('像素数量超过声明的大小。')
    return width, height, bytes(values), 'plain-pnm'


def png(payload: bytes, channels: int):
    if payload[:8] != b'\x89PNG\r\n\x1a\n' or payload[12:16] != b'IHDR' or len(payload) < 33:
        raise ValueError('PNG 文件头不完整。')
    w, h, depth, kind = struct.unpack_from('>IIBB', payload, 16)
    dimensions(w, h)
    if depth != 8 or kind != (0 if channels == 1 else 2):
        raise ValueError('编号图要用 8 位灰度 L，彩图要用 RGB。调色板、透明通道和 16 位须先核对编码。')
    try:
        from PIL import Image, __version__
    except ImportError as exc:
        raise ValueError('读取 PNG 需要 Pillow，安装步骤见 README。P2/P3 示例可直接运行。') from exc
    with Image.open(io.BytesIO(payload), formats=['PNG']) as check:
        check.verify()
    with Image.open(io.BytesIO(payload), formats=['PNG']) as image:
        if (image.mode != ('L' if channels == 1 else 'RGB') or image.size != (w, h)
                or getattr(image, 'n_frames', 1) != 1 or 'transparency' in image.info):
            raise ValueError('请提供无透明层的单帧 L 或 RGB 图。')
        return w, h, image.tobytes(), 'Pillow-' + __version__


def read_raster(root: Path, name: str, channels: int = 1) -> Raster:
    path = inside(root, name)
    ext = path.suffix.lower()
    if ext == '.png':
        read = png
    elif ext == ('.pgm' if channels == 1 else '.ppm'):
        read = plain_pnm
    else:
        raise ValueError('编号图扩展名用 .pgm 或 .png，彩图用 .ppm 或 .png。')
    data = read_bytes(path)
    w, h, pixels, decoder = read(data, channels)
    if len(pixels) != w * h * channels:
        raise ValueError('解码后的长度与尺寸不符。')
    return Raster(w, h, channels, pixels, hashlib.sha256(data).hexdigest(), decoder)


def color_pairs(gray: Raster, colors: Raster) -> Counter:
    if (gray.width, gray.height) != (colors.width, colors.height):
        raise ValueError('灰度图与彩图尺寸不同，不能逐像素对照。')
    if colors.decoder.startswith('Pillow-'):
        # Count unique (red, green, blue, id) without converting an ID to brightness.
        from PIL import Image
        size = (gray.width, gray.height)
        rgb = Image.frombytes('RGB', size, colors.data)
        ids = Image.frombytes('L', size, gray.data)
        pairs = Image.merge('RGBA', (*rgb.split(), ids)).getcolors(MAX_PAIRS)
        if pairs is None:
            raise ValueError('颜色与编号组合超过 4096 种，请确认是否误选了照片。')
        return Counter({(k, (r, g, b)): n for n, (r, g, b, k) in pairs})
    pairs = Counter()
    for i, code in enumerate(gray.data):
        offset = 3 * i
        pairs[code, tuple(colors.data[offset:offset + 3])] += 1
        if len(pairs) > MAX_PAIRS:
            raise ValueError('颜色与编号组合超过 4096 种，请确认是否误选了照片。')
    return pairs


def representative(image: Raster, code: int, count: int) -> tuple[int, int]:
    """Return an actual occurrence, the lower median pixel in row-major order."""
    start, stop = 0, len(image.data)
    needed = (count + 1) // 2
    while stop - start > 1:
        mid = (start + stop) // 2
        left = image.data.count(code, start, mid)
        if left >= needed:
            stop = mid
        else:
            start, needed = mid, needed - left
    if image.data[start] != code:
        raise ValueError('取样时找不到该编号。')
    return start % image.width, start // image.width


def inventory(root: Path):
    folder = data_root(root)
    records, skipped = [], []
    entries = 0

    def walk(parent):
        nonlocal entries
        for path in sorted(parent.iterdir(), key=lambda x: x.name):
            entries += 1
            if entries > 50000:
                raise ValueError('目录项过多，请分批处理，每批最多 5 万项。')
            relative = path.relative_to(folder).as_posix()
            if path.name.startswith('.') or not (plain(path, True) or plain(path)):
                skipped.append(relative)
            elif path.is_dir():
                walk(path)
            elif path.suffix.lower() in ('.pgm', '.png'):
                records.append({'mask': relative, 'group': path.parent.name if path.parent != folder else ''})
                if len(records) > MAX_ITEMS:
                    raise ValueError('一批最多 4096 张编号图。')
    walk(folder)
    if not records:
        raise ValueError('目录中没有 .pgm 或 .png 掩膜。')
    return {'schema': 'mask-audit/1', 'background': 0, 'maps': {}, 'items': records}, skipped
