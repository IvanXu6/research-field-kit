"""Optional offline replay of one pinned Aframe network. No downloads in this script."""
import argparse
import csv
import io
import json
import math
import os
from importlib import metadata, util
from pathlib import Path
import sys
from weights import local, SHA

FS = 2048
STEP = 16
WINDOW = 193
OFFSET = -255
RATE = 128

def read(path, np):
    data = np.empty((2, 96 * FS), dtype=np.float32)
    if path.stat().st_size > 32 * 1024 * 1024:
        raise ValueError('File larger than 32 MiB.')
    with path.open('r', encoding='utf-8-sig', newline='') as f:
        reader = csv.reader(f)
        header = [s.strip().upper() for s in next(reader, [])]
        if sorted(header) != ['H1', 'L1']:
            raise ValueError('Use an H1,L1 header.')
        order = [header.index('H1'), header.index('L1')]
        count = 0
        zeros = [0, 0]
        for row in reader:
            if len(row) != 2 or count >= 96 * FS:
                raise ValueError(f'Expected 96 seconds x 2048 Hz with two columns. Check row {count + 2}.')
            for m, i in enumerate(order):
                x = float(row[i])
                if not math.isfinite(x) or abs(x) > 1e25:
                    raise ValueError(f'Invalid row {count + 2}.')
                data[m, count] = x
                zeros[m] = zeros[m]+1 if data[m, count] == 0 else 0
                if zeros[m] >= FS//4:
                    raise ValueError('At least 0.25 seconds of zeros. Check the source.')
            count += 1
    if count != 96 * FS or np.any(np.ptp(data, axis=1) == 0):
        raise ValueError('Use 196608 paired samples at 2048 Hz. Neither channel may be constant.')
    return data

def scan(sequence, checkpoint, torch, np):
    # Load the installed upstream preprocessing module without optional CLI packages.
    path = metadata.distribution('ml4gw-buoy').locate_file('buoy/utils/preprocessing.py')
    spec = util.spec_from_file_location('aframe_preprocessing', path)
    prep = util.module_from_spec(spec)
    spec.loader.exec_module(prep)
    torch.set_num_threads(2)
    net = torch.jit.load(io.BytesIO(checkpoint), map_location='cpu').eval()
    cfg = dict(sample_rate=FS, kernel_length=1.5, fduration=1, inference_sampling_rate=RATE)
    white = prep.BatchWhitener(**cfg, fftlength=2.5, highpass=32, batch_size=32, return_whitened=True)
    state = prep.BackgroundSnapshotter(**cfg, psd_length=64).state_size
    if state != int((64+1+1.5)*FS)-STEP:
        raise ValueError('Unexpected preprocessing state.')
    raw, blocks = [], []
    data = torch.from_numpy(sequence)[None]
    with torch.inference_mode():
        for i in range(72*FS, 90*FS, 32*STEP):
            frames, block = white(data[:, :, i-state:i+32*STEP])
            if tuple(frames.shape) != (32, 2, 3072):
                raise ValueError('Unexpected preprocessing dimensions.')
            raw.append(net(frames.float()).cpu()[:, 0].numpy().copy())
            blocks.append(block.float().reshape(2, -1).cpu().numpy().copy())
        raw = np.concatenate(raw)
        average = np.convolve(raw, np.ones(WINDOW)/WINDOW, mode='valid')
        start = -OFFSET - (WINDOW-1)
        track = average[start:start+16*RATE]
        if len(track) != 2048 or not np.isfinite(track).all():
            raise ValueError('No usable score track.')
        # The peak refers to an average of 193 windows. Perturb one nearby kernel only.
        right = int(np.argmax(track)) - OFFSET
        index = int(round((right-96-16)/32))*32 + 16
        slab = blocks[index//32]
        shifts = [-204, -123, -41, -20, -10, 0, 10, 20, 41, 123, 204]
        frames = np.stack([np.stack([slab[0, 256:3328], slab[1, 256-d:3328-d]]) for d in shifts])
        scores = net(torch.from_numpy(frames)).cpu().numpy()[:, 0]
        if not np.isfinite(scores).all() or abs(float(scores[5])-float(raw[index])) > .001:
            raise ValueError('Unshifted score disagrees with original kernel.')
    return dict(hash=SHA, track=track.tolist(), shifts=shifts, scores=scores.tolist(),
                probeSec=8+(index+OFFSET+96)/RATE)

def main(args):
    # The CLI requires the exact weight hash before torch.jit.load is called.
    if args.out.exists():
        raise FileExistsError('Choose a new output file.')
    if args.gps is not None and not 0 <= args.gps <= 9999999900:
        raise ValueError('Expected a non-negative GPS start in seconds.')
    checkpoint = local(args.weights)
    if args.deps:
        sys.path.insert(0, str(args.deps.resolve(strict=True)))
    for name, version in [('torch','2.9.1+cpu'),('ml4gw','0.9.0'),('ml4gw-buoy','0.6.1'),('numpy','2.2.5')]:
        if metadata.version(name) != version:
            raise ValueError(f'Expected {name} {version}. See model/README.md.')
    import numpy as np
    sequence = read(args.input, np)
    import torch
    model = scan(sequence, checkpoint, torch, np)
    # Seconds in the exported review are relative to the final 32 seconds.
    payload = dict(format='pair-aframe-v1', rate=FS, gps=None if args.gps is None else args.gps+64,
                   model=model, channels=sequence[:, -32*FS:].tolist())
    encoded = json.dumps(payload, allow_nan=False, separators=(',', ':')).encode()
    with args.out.open('xb') as f:
        f.write(encoded)
    print(json.dumps(dict(peakSec=8+int(np.argmax(model['track']))/RATE, mean193=max(model['track']),
                          probeSec=model['probeSec'], single=model['scores'][5], shifted41=model['scores'][8],
                          bytes=len(encoded))))

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='96 s CSV to a local two-station review record with an Aframe track.')
    ap.add_argument('input', type=Path)
    ap.add_argument('--out', required=True, type=Path)
    ap.add_argument('--weights', required=True, type=Path)
    ap.add_argument('--gps', type=float, help='GPS start of the original 96 s CSV')
    ap.add_argument('--deps', type=Path, help='Optional private pip --target directory')
    args = ap.parse_args()
    os.environ['CUDA_VISIBLE_DEVICES'] = ''
    try:
        main(args)
    except Exception as exc:
        print(json.dumps({'error': type(exc).__name__, 'message': str(exc)}), file=sys.stderr)
        raise SystemExit(2)
