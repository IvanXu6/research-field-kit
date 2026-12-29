#!/usr/bin/env python3
"""Command line entry point for mask-audit. All inputs and exports remain local."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from maskcheck import __version__
from maskcheck.core import audit, explain, gate
from maskcheck.raster import inventory, read_json


def parser():
    result = argparse.ArgumentParser(description='比对编号掩膜、彩图、整图名称和人工核对点。')
    result.add_argument('--version', action='version', version=__version__)
    commands = result.add_subparsers(dest='command', required=True)
    walk = commands.add_parser('inventory', help='扫描只含编号图的目录，生成可填写的核对点')
    walk.add_argument('root', type=Path, help='含 .pgm 或 .png 的本机目录')
    run = commands.add_parser('check', help='按清单逐图检查')
    run.add_argument('spec', type=Path, help='填写后的 input.json')
    run.add_argument('--root', type=Path, required=True, help='清单内相对路径的起点')
    run.add_argument('--expect', help='要求特定编号表符合已标注证据，用退出码区分冲突与缺证')
    for cmd in (walk, run):
        cmd.add_argument('--out', type=Path, required=True, help='新目录，不得覆盖已有文件')
    return result


def json_text(value):
    return json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + '\n'


def output(folder, name, text):
    with (folder / name).open('x', encoding='utf-8', newline='\n') as f:
        f.write(text)


def run(args):
    if args.out.exists() or args.out.is_symlink():
        raise ValueError('输出位置已存在，请用一个新目录名。')
    if args.command == 'inventory':
        spec, skipped = inventory(args.root)
    else:
        spec, skipped = read_json(args.spec), []
    expect = getattr(args, 'expect', None)
    if expect is not None and (not isinstance(spec, dict) or
                               not isinstance(spec.get('maps'), dict) or expect not in spec['maps']):
        raise ValueError('没有此候选表。请核对 --expect 名称。')
    report, draft = audit(spec, args.root)
    report['skipped_entries'] = skipped
    code = gate(report, expect)
    report['request'] = {'expect': expect, 'exit': code}
    summary = explain(report)
    if skipped:
        summary += f'扫描时跳过 {len(skipped)} 个隐藏条目或非普通文件，见 skipped_entries。\n'
    args.out.mkdir(mode=0o700)
    output(args.out, 'input.json', json_text(draft))
    output(args.out, 'summary.txt', summary)
    output(args.out, 'report.json', json_text(report))
    overview = {
        'exit': code, 'read': report['read'], 'total': report['total'],
        'errors': len(report['errors']), 'skipped': len(skipped),
        'multi_id_images': report['multi_id_images'], 'palette': report['palette']['status'],
        'maps': {tag: row['status'] for tag, row in report['maps'].items()},
        'outputs': ['summary.txt', 'report.json', 'input.json']
    }
    print(json_text(overview), end='')
    return code


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    try:
        return run(parser().parse_args())
    except (OSError, ValueError, RecursionError) as error:
        message = '无法读写指定的路径，请核对目录和权限。' if isinstance(error, OSError) else str(error)
        print(json_text({'exit': 2, 'error': message}), end='', file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
