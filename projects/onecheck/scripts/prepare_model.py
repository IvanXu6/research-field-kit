"""Optional browser-only encoder. Offline unless --download is explicitly requested."""
import argparse
import base64
import hashlib
import io
import json
import re
import tarfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REVISION = '75c43b069aac4d136ba6bc1122f995fedcfd2781'
CATALOG = 'https://huggingface.co/api/models?search=bge-small-zh-v1.5&limit=200&full=true'
RUNTIME = 'https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.22.0.tgz'
FILES = {
    'model_quantized.onnx': ('onnx/model_quantized.onnx',
        '15b717c382bcb518ba457b93ea6850ede7f4f1cd8937454aa06972366cd19bcc', 24010842),
    'tokenizer.json': ('tokenizer.json',
        '48cea5d44424912a6fd1ea647bf4fe50b55ab8b1e5879c3275f80e339e8fae26', 439125),
    'ort.tgz': ('', 'e293551f9d36d003e293d0f2937fee7b3dfdcef76d71d1449b55e2d4157c7aea', 20387966),
}
OUTPUT = 'c4d8bddcffd526a999c89d98f803f05128e4ea2f18e86c77626573bf3c0a66df'


def pinned_location(repo):
    """Look up the exact conversion revision. Never select by rank or latest tag."""
    if not repo:
        with urllib.request.urlopen(CATALOG, timeout=30) as reply:
            models = json.loads(reply.read(6_000_000))
        matches = [m['id'] for m in models if m.get('sha') == REVISION and
                   m.get('id', '').endswith('/bge-small-zh-v1.5')]
        if len(matches) != 1:
            raise ValueError('Exact conversion not found. Supply its --repo or use --from-dir.')
        repo = matches[0]
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]*/bge-small-zh-v1\.5', repo):
        raise ValueError('Expected a model repository ending in /bge-small-zh-v1.5')
    base = 'https://huggingface.co/' + repo
    print('Model revision:', base + '/tree/' + REVISION)
    return base + '/resolve/' + REVISION + '/'


def read_source(name, folder, base):
    relative, checksum, size = FILES[name]
    if folder:
        path = folder / name
        if path.is_symlink() or not path.is_file():
            raise ValueError(f'Expected a regular file: {name}')
        stream = path.open('rb')
    else:
        stream = urllib.request.urlopen(base + relative if relative else RUNTIME, timeout=90)
    with stream:
        data = stream.read(size+1)
    if len(data) != size or hashlib.sha256(data).hexdigest() != checksum:
        raise ValueError(f'Unexpected bytes in {name}. No model installed.')
    return data


def assemble(source):
    def encode(data):
        return base64.b64encode(data).decode('ascii')

    vocab = json.loads(source['tokenizer.json'])['model']['vocab']
    with tarfile.open(fileobj=io.BytesIO(source['ort.tgz']), mode='r:gz') as tf:
        def read(name):
            return tf.extractfile('package/dist/'+name).read()
        payload = dict(ort=read('ort.wasm.min.js').decode(),
                       mod=read('ort-wasm-simd-threaded.mjs').decode(),
                       wasm=encode(read('ort-wasm-simd-threaded.wasm')),
                       onnx=encode(source['model_quantized.onnx']),
                       vocab=sorted(vocab, key=vocab.get))
    code = ('// Optional local browser assets. See ../THIRD_PARTY.md\n'
            'window.BGE_DATA='+json.dumps(payload, separators=(',', ':'), ensure_ascii=True)+';\n').encode()
    if hashlib.sha256(code).hexdigest() != OUTPUT:
        raise ValueError('Local asset assembly changed. No output written.')
    return code


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    opts = parser.add_mutually_exclusive_group(required=True)
    opts.add_argument('--from-dir', type=Path, help='Local folder containing the three pinned files')
    opts.add_argument('--download', action='store_true', help='Request model files and ONNX Runtime from public registries')
    parser.add_argument('--repo', help='Optional conversion repository ID if the pinned revision is no longer current')
    args = parser.parse_args()
    if args.repo and not args.download:
        parser.error('--repo requires --download')
    target = ROOT / 'assets' / 'bge-zh.js'
    if target.exists() or target.is_symlink() or target.parent.is_symlink():
        raise FileExistsError('Use a clean project copy. Existing asset or link protected.')
    base = pinned_location(args.repo) if args.download else ''
    code = assemble({name: read_source(name, args.from_dir, base) for name in FILES})
    target.parent.mkdir(exist_ok=True)
    with target.open('xb') as f:
        f.write(code)
    print('Local model SHA-256:', OUTPUT)
    print('Enable with node scripts/build.cjs --model')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, tarfile.TarError) as error:
        raise SystemExit(str(error)) from None
