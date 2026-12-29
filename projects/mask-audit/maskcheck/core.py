"""Separate storage consistency, image-level evidence and named point evidence."""
from __future__ import annotations

import copy
import hashlib
import itertools
import json
from collections import Counter, defaultdict
from pathlib import Path

from . import __version__
from .raster import MAX_ITEMS, color_pairs, data_root, read_raster, representative


def keys(obj, allowed, required=()):
    if not isinstance(obj, dict) or set(obj) - set(allowed) or set(required) - set(obj):
        raise ValueError('字段缺失或有多余字段。可用字段为 ' + '、'.join(sorted(allowed)))


def name(value):
    if (not isinstance(value, str) or not value or value != value.strip()
            or len(value) > 256 or any(ord(c) < 32 for c in value)):
        raise ValueError('名称必须是首尾无空格的非空短文本。')
    return value


def number(value):
    if type(value) is not int or not 0 <= value <= 255:
        raise ValueError('编号和色值应为 0 到 255 的整数。')
    return value


def code(key):
    if not isinstance(key, str) or len(key) > 3 or not key.isascii() or not key.isdigit() or str(int(key)) != key:
        raise ValueError('编号键需为十进制整数字符串，例如 "4"。请勿直接填入名称到编号的字典。')
    return number(int(key))


def settings(spec):
    fields = {'schema', 'background', 'ignore', 'maps', 'palette', 'items'}
    keys(spec, fields, {'schema', 'background', 'maps', 'items'})
    if spec['schema'] != 'mask-audit/1':
        raise ValueError('需要 mask-audit/1 格式的清单。')
    background = number(spec['background'])
    ignore = spec.get('ignore', [])
    if (not isinstance(ignore, list) or len({number(v) for v in ignore}) != len(ignore)
            or background in ignore):
        raise ValueError('ignore 须为无重复的编号列表，不含背景。')
    excluded = {background, *ignore}
    if not isinstance(spec['maps'], dict) or len(spec['maps']) > 12:
        raise ValueError('最多提供 12 份编号表。')
    maps = {}
    for tag, mapping in spec['maps'].items():
        if not isinstance(mapping, dict) or not mapping:
            raise ValueError('每张候选表需含编号到名称的对应。尚未收集时令 maps 为 {}。')
        mapped = {code(k): name(v) for k, v in mapping.items()}
        if set(mapped) & excluded:
            raise ValueError('候选名称表只填前景编号，请移除背景和忽略值。')
        maps[name(tag)] = mapped
    if not isinstance(spec.get('palette', {}), dict):
        raise ValueError('palette 应为编号到 RGB 三元组的字典。')
    palette = {}
    for k, v in spec.get('palette', {}).items():
        if not isinstance(v, list) or len(v) != 3:
            raise ValueError('颜色请写成 [红, 绿, 蓝]。')
        palette[code(k)] = tuple(number(c) for c in v)
    items = spec['items']
    if not isinstance(items, list) or not 1 <= len(items) <= MAX_ITEMS:
        raise ValueError('每份清单需要 1 到 4096 个样本。')
    masks = set()
    for i, item in enumerate(items):
        try:
            keys(item, {'mask', 'colors', 'group', 'labels', 'points', 'source'}, {'mask'})
            if not isinstance(item['mask'], str) or item['mask'] in masks:
                raise ValueError('同一张掩膜不能重复计数。')
            masks.add(item['mask'])
            if 'colors' in item and not isinstance(item['colors'], str):
                raise ValueError('colors 应为配套彩图的相对路径。')
            if 'group' in item and item['group'] != '':
                name(item['group'])
            if 'source' in item:
                name(item['source'])
            if 'labels' in item:
                values = item['labels']
                if (not isinstance(values, list) or len(values) > 256 or
                        len(set(name(v) for v in values)) != len(values)):
                    raise ValueError('labels 是整张图的完整名称列表，同一个名称写一次。')
            points = item.get('points', [])
            if not isinstance(points, list) or len(points) > 4096:
                raise ValueError('每张图最多可列 4096 个核对点。')
            xy = set()
            for p in points:
                keys(p, {'x', 'y', 'label', 'source'}, {'x', 'y', 'label'})
                x, y = p['x'], p['y']
                if type(x) is not int or type(y) is not int or (x, y) in xy:
                    raise ValueError('坐标使用整数，不能重复。')
                xy.add((x, y))
                if p['label'] is not None:
                    name(p['label'])
                if 'source' in p:
                    name(p['source'])
        except ValueError as exc:
            raise ValueError(f'第 {i + 1} 个样本，{exc}') from exc
    return excluded, maps, palette


def invert(table):
    reverse = defaultdict(list)
    for k, v in sorted(table.items()):
        reverse[v].append(k)
    return reverse


def ambiguous_pairs(mapping):
    return {v: ks for v, ks in invert(mapping).items() if len(ks) > 1}


def examine(folder, item, excluded, palette):
    gray = read_raster(folder, item['mask'])
    hist = Counter(gray.data)
    ids = sorted(set(hist) - excluded)
    flags = bytes(int(k not in excluded) for k in range(256))
    binary = gray.data.translate(flags)
    record = {
        'mask': item['mask'], 'group': item.get('group'), 'source': item.get('source'),
        'width': gray.width, 'height': gray.height, 'decoder': gray.decoder,
        'sha256': gray.digest, 'histogram': {str(k): hist[k] for k in sorted(hist)},
        'ids': ids, 'labels': item.get('labels'), 'points': [],
        'foreground_pixels': binary.count(1),
        'binary_sha256': hashlib.sha256(binary).hexdigest()
    }
    draft = copy.deepcopy(item)
    if 'points' in draft:
        draft['points'] = []
    for p in item.get('points', []):
        k = gray.at(p['x'], p['y'])
        if k in excluded and p['label'] is None:
            continue  # A newly declared ignore value can retire an unanswered suggestion.
        if k in excluded:
            raise ValueError(f'核对点 ({p["x"]}, {p["y"]}) 落在背景或忽略值上。')
        draft['points'].append(copy.deepcopy(p))
        record['points'].append({**p, 'id': k})
    present = {p['id'] for p in record['points']}
    for k in ids:
        if k not in present:
            x, y = representative(gray, k, hist[k])
            draft.setdefault('points', []).append({'x': x, 'y': y, 'label': None})
    pairs = Counter()
    if 'colors' in item:
        rgb = read_raster(folder, item['colors'], channels=3)
        pairs = color_pairs(gray, rgb)
        record['colors'] = item['colors']
        record['colors_sha256'] = rgb.digest
        record['id_rgb_counts'] = [
            {'id': k, 'rgb': list(color), 'pixels': n} for (k, color), n in sorted(pairs.items())]
        if palette:
            selected = [(k, c, n) for (k, c), n in pairs.items() if k in palette]
            record['palette'] = {
                'compared': sum(n for _, _, n in selected),
                'unlisted': sum(n for (k, _), n in pairs.items() if k not in palette),
                'rgb_diff': sum(n for k, c, n in selected if c != palette[k]),
                'bgr_diff': sum(n for k, c, n in selected if c[::-1] != palette[k]),
            }
    return record, draft, pairs


def assess(mapping, record):
    ids = record['ids']
    missing = sorted(set(ids) - set(mapping))
    actual = sorted({mapping[k] for k in ids if k in mapping})
    image_match = None
    if record['labels'] is not None:
        image_match = not missing and actual == sorted(record['labels'])
    points = []
    for p in record['points']:
        if p['label'] is not None:
            predicted = mapping.get(p['id'])
            points.append({'x': p['x'], 'y': p['y'], 'id': p['id'],
                           'expected': p['label'], 'predicted': predicted,
                           'match': predicted == p['label']})
    covered = {p['id'] for p in points if p['match']}
    return {'predicted_labels': actual, 'missing_ids': missing,
            'labels_match': image_match, 'point_checks': points,
            'unchecked_ids': sorted(set(ids) - covered)}


def map_summary(tag, mapping, rows, observed):
    matches = [r['checks'][tag] for r in rows]
    collisions = ambiguous_pairs(mapping)
    details = [item for row in matches for item in row['point_checks']]
    named = sum(r['labels_match'] is not None for r in matches)
    confirmed = sum(r['labels_match'] is True for r in matches)
    points_ok = sum(p['match'] for p in details)
    unchecked = sum(len(r['unchecked_ids']) for r in matches)
    unknown = sorted(observed - set(mapping))
    if unknown or collisions or confirmed < named or points_ok < len(details):
        status = 'CONFLICT'
    elif not observed or unchecked:
        status = 'UNVERIFIED'
    else:
        status = 'CONSISTENT_AT_POINTS'
    return {
        'status': status, 'image_agree': confirmed, 'images_with_labels': named,
        'point_agree': points_ok, 'points_with_labels': len(details),
        'image_id_pairs_without_support': unchecked,
        'unknown_ids': unknown, 'unused_ids': sorted(set(mapping) - observed),
        'name_collisions': collisions,
        'image_conflicts': [r['mask'] for r in rows if r['checks'][tag]['labels_match'] is False],
        'point_conflicts': [r['mask'] for r in rows if any(
            not p['match'] for p in r['checks'][tag]['point_checks'])]
    }


def compare_maps(maps, rows):
    """Count item pairs where set comparison hides a different ID assignment."""
    for a, b in itertools.combinations(maps, 2):
        examples = []
        visible = hidden = incomplete = 0
        for row in rows:
            left, right = row['checks'][a], row['checks'][b]
            if left['missing_ids'] or right['missing_ids']:
                incomplete += 1
            elif left['predicted_labels'] != right['predicted_labels']:
                visible += 1
            elif any(maps[a][k] != maps[b][k] for k in row['ids']):
                hidden += 1
                if len(examples) < 10:
                    examples.append(row['mask'])
        yield {'maps': [a, b], 'changed_set': visible, 'incomplete': incomplete,
               'same_set_different_assignment': hidden, 'examples': examples}


def summarize_colors(rows, observed_pairs, palette):
    by_id, by_color = defaultdict(set), defaultdict(set)
    for (k, rgb) in observed_pairs:
        by_id[k].add(rgb)
        by_color[rgb].add(k)
    compared = [r['palette'] for r in rows if 'palette' in r]
    total = {key: sum(c[key] for c in compared)
             for key in ('compared', 'unlisted', 'rgb_diff', 'bgr_diff')}
    total.update({
        'images': sum('colors' in r for r in rows),
        'rgb_diff_images': sum(c['rgb_diff'] > 0 for c in compared),
        'bgr_diff_images': sum(c['bgr_diff'] > 0 for c in compared),
        'multiple_colors': {str(k): sorted(v) for k, v in sorted(by_id.items()) if len(v) > 1},
        'shared_colors': [{'rgb': list(k), 'ids': sorted(v)}
                          for k, v in sorted(by_color.items()) if len(v) > 1],
        'observed': [{'id': k, 'rgb': list(rgb), 'pixels': n}
                     for (k, rgb), n in sorted(observed_pairs.items())]
    })
    if total['multiple_colors'] or total['shared_colors'] or total['rgb_diff']:
        total['status'] = 'CONFLICT'
    elif not total['images']:
        total['status'] = 'PARTIAL' if palette else 'NO_COLORS'
    elif not palette:
        total['status'] = 'OBSERVED_ONLY'
    elif total['unlisted'] or total['images'] < len(rows):
        total['status'] = 'PARTIAL'
    else:
        total['status'] = 'PALETTE_MATCH'
    return total


def audit(spec: dict, root: Path):
    """Return a report and an editable copy. No file is written by this function."""
    folder = data_root(root)
    excluded, maps, palette = settings(spec)
    reviewed, failed, draft = [], [], {**spec, 'items': []}
    observed, pairs = Counter(), Counter()
    for item in spec['items']:
        try:
            row, edited, counts = examine(folder, item, excluded, palette)
            row['checks'] = {tag: assess(m, row) for tag, m in maps.items()}
            reviewed.append(row)
            observed.update(row['ids'])
            pairs.update(counts)
            draft['items'].append(edited)
        except (OSError, ValueError, SyntaxError) as e:
            # Avoid putting a local absolute path from FileNotFoundError into a shareable report.
            reason = '未找到或无法读取文件。' if isinstance(e, OSError) else str(e)
            failed.append({'mask': item['mask'], 'reason': reason})
            draft['items'].append(copy.deepcopy(item))
    palette_report = summarize_colors(reviewed, pairs, palette)
    duplicate_hashes = defaultdict(list)
    for row in reviewed:
        duplicate_hashes[row['sha256']].append(row['mask'])
    report = {
        'schema': 'mask-audit/result/1', 'version': __version__,
        'input_sha256': hashlib.sha256(json.dumps(spec, sort_keys=True, ensure_ascii=False,
                                                     separators=(',', ':')).encode()).hexdigest(),
        'total': len(spec['items']), 'read': len(reviewed), 'errors': failed,
        'duplicate_contents': [names for names in duplicate_hashes.values() if len(names) > 1],
        'foreground_id_counts': {str(k): v for k, v in sorted(observed.items())},
        'multi_id_images': sum(len(r['ids']) > 1 for r in reviewed),
        'empty_images': sum(not r['ids'] for r in reviewed),
        'image_id_pairs': sum(observed.values()),
        'foreground_pixels': sum(r['foreground_pixels'] for r in reviewed),
        'palette': palette_report,
        'maps': {tag: map_summary(tag, mapping, reviewed, set(observed)) for tag, mapping in maps.items()},
        'contrasts': list(compare_maps(maps, reviewed)), 'records': reviewed
    }
    return report, draft


def gate(report, expect=None):
    if report['errors']:
        return 2
    if expect is None:
        return 0
    if expect not in report['maps']:
        raise ValueError('没有此候选表。请核对 --expect 名称。')
    status = report['maps'][expect]['status']
    color = report['palette']['status']
    if status == 'CONFLICT' or color == 'CONFLICT':
        return 1
    if status != 'CONSISTENT_AT_POINTS' or color == 'PARTIAL':
        return 3
    return 0


def explain(report):
    lines = [
        f"读到 {report['read']} / {report['total']} 张编号图，其中 {report['multi_id_images']} 张有多个前景编号。",
        f"前景共 {report['foreground_pixels']:,} 个像素。每张图里出现的每种编号各算一次，共 {report['image_id_pairs']} 项。"
    ]
    if report['errors']:
        lines.append(f"有 {len(report['errors'])} 份输入没读完，以下统计只覆盖成功的样本。")
        for issue in report['errors'][:5]:
            lines.append(f"  {issue['mask']}　{issue['reason']}")
    if report['duplicate_contents']:
        lines.append('有不同路径的掩膜逐字节相同，统计仍按文件计，请核对是否重复采样。')
    if not report['maps']:
        lines.append('未填写编号表。请在 input.json 填写候选表和独立核过的点名。')
    states = {'CONFLICT': '有冲突', 'UNVERIFIED': '缺少点位证据',
              'CONSISTENT_AT_POINTS': '已核的点吻合'}
    for tag, stats in report['maps'].items():
        lines.append('')
        lines.append(f"{tag} · {states[stats['status']]}")
        images = (f"{stats['image_agree']} / {stats['images_with_labels']}"
                  if stats['images_with_labels'] else '没有整图名称')
        points = (f"{stats['point_agree']} / {stats['points_with_labels']}"
                  if stats['points_with_labels'] else '没有已命名的点')
        lines.append(f"  整图名称集合吻合　{images}　　点上名称吻合　{points}")
        lines.append(f"  尚无吻合点支持的图内编号　{stats['image_id_pairs_without_support']} 项")
        for field, title in [('unknown_ids', '表里没有这些编号'), ('unused_ids', '本批没见到这些编号'),
                             ('name_collisions', '多个编号共用名称')]:
            if stats[field]:
                lines.append(f"  {title}　{stats[field]}")
        mismatch = next(((r['mask'], p) for r in report['records']
                         for p in r['checks'][tag]['point_checks'] if not p['match']), None)
        if mismatch:
            file, p = mismatch
            lines.append(f"  打开 {file}，查看 ({p['x']}, {p['y']})。读到编号 {p['id']}，"
                         f"表里是 {p['predicted'] or '未定义'}，核对点写的是 {p['expected']}。")
        if stats['image_conflicts']:
            lines.append('  整图不一致的例子　' + stats['image_conflicts'][0])
    for pair in report['contrasts']:
        if pair['same_set_different_assignment']:
            a, b = pair['maps']
            lines.append(f"\n{a} 和 {b} 在 {pair['same_set_different_assignment']} 张图上给出相同的名称集合，"
                         f"却把名字给了不同的编号。可先核对 {pair['examples'][0]}。")
    colors = report['palette']
    if colors['images']:
        lines.append(f"\n已对齐 {colors['images']} 张彩图。状态 {colors['status']}。")
        if colors['compared']:
            lines.append(f"按 RGB 检查有 {colors['rgb_diff']:,} 个像素与色表不符，"
                         f"交换红蓝后有 {colors['bgr_diff']:,} 个。未自动改色。")
        if colors['multiple_colors'] or colors['shared_colors']:
            lines.append('有编号或颜色同时对应多个值。详见 report.json 中的 palette。')
    lines.extend(['', '文件夹仅作来源记录。核对点从左上角 (0, 0) 开始，先横坐标、后纵坐标。',
                  '请对照原图或独立标注填写 input.json 中的空白名称。一个点无法证明整片区域都正确。'])
    return '\n'.join(lines) + '\n'
