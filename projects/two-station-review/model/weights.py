"""Optional network request only in the explicit fetch command. Python 3.12 standard library."""
from pathlib import Path
import argparse
import hashlib
import json
import sys

REV = '2bd04c8e5cce1fa6d6dbfadee457bd24e684a7a3'
SHA = 'ee1d1b47d622b008ec4fce39476239876af175fbfe3c3526819ad976b9699d3e'
SIZE = 29132848
URL = f'https://huggingface.co/ML4GW/aframe/resolve/{REV}/aframe.pt'

def verified(data):
    if len(data) != SIZE or hashlib.sha256(data).hexdigest() != SHA:
        raise ValueError('Unexpected Aframe version or damaged file. Refusing to load.')
    return data

def local(path):
    if path.stat().st_size != SIZE:
        raise ValueError('Wrong file size. Refusing to load.')
    return verified(path.read_bytes())

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='Fetch pinned ML4GW/aframe weights or check an existing file.')
    ap.add_argument('action', choices=['fetch', 'check'])
    ap.add_argument('file', type=Path)
    args = ap.parse_args()
    try:
        if args.action == 'fetch':
            if args.file.exists():
                raise FileExistsError('Choose a new destination or run check.')
            from urllib.request import urlopen
            with urlopen(URL, timeout=75) as f:
                data = verified(f.read(SIZE + 1))
            with args.file.open('xb') as f:
                f.write(data)
        local(args.file)
        print(json.dumps({'size': SIZE, 'sha256': SHA, 'revision': REV}))
    except Exception as exc:
        print(str(exc), file=sys.stderr)
        raise SystemExit(2)
