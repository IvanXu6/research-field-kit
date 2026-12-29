"""Convert two trusted, local GWOSC HDF5 files into aligned, quality-checked CSV."""
from pathlib import Path
import argparse
import sys
import json
import math

def decode(t):
    return t.decode('ascii').strip() if isinstance(t, bytes) else str(t).strip()

def check_flags(file, start, end):
    checks = {}
    for folder, key, flags in [
        ('simple', 'DQ', ['DATA', 'CBC_CAT1', 'CBC_CAT2']),
        ('injections', 'Inj', ['NO_CBC_HW_INJ', 'NO_BURST_HW_INJ']),
    ]:
        base = f'quality/{folder}/{key}'
        labels = [decode(t) for t in file[base+'Shortnames'][()]]
        mask = file[base+'mask'][start:end]
        if len(mask) != end-start:
            raise ValueError('Incomplete quality flags.')
        for label in flags:
            if label not in labels:
                if label == 'CBC_CAT2':
                    checks[label] = None
                    continue
                raise ValueError('Cannot check '+label)
            bit = 1 << labels.index(label)
            bad = sum(1 for x in mask if not (int(x) & bit))
            checks[label] = bad
            if bad and label != 'CBC_CAT2':
                raise ValueError(f'{bad} seconds failed {label}. Pick a clean interval.')
    return checks

def load(file, site, gps, seconds, np):
    if decode(file['meta/Detector'][()]) != site:
        raise ValueError(f'Expected detector {site}. Check the order of files.')
    t0 = int(file['meta/GPSstart'][()])
    duration = int(file['meta/Duration'][()])
    x = file['strain/Strain']
    if x.ndim != 1 or duration <= 0 or len(x)%duration:
        raise ValueError('Inconsistent duration.')
    hz = len(x)//duration
    if hz not in (2048, 4096, 8192, 16384) or not math.isclose(float(x.attrs['Xspacing'])*hz, 1, abs_tol=1e-8):
        raise ValueError('Unsupported sample rate or spacing.')
    if 'Xstart' in x.attrs and abs(float(x.attrs['Xstart'])-t0) > 1e-6:
        raise ValueError('Strain start disagrees with GPS metadata.')
    # Use real padding during downsampling. Never fill a missing second with zero.
    pad = int(hz != 2048 and seconds == 96)
    a, b = gps-t0-pad, gps-t0+seconds+pad
    if a < 0 or b > duration:
        raise ValueError('Not enough aligned data. 96 s resampling requires an extra second on both sides.')
    flags = check_flags(file, a, b)
    values = np.asarray(x[a*hz:b*hz], dtype=np.float64)
    if not np.isfinite(values).all() or np.ptp(values) == 0:
        raise ValueError('Channel is constant or contains gaps.')
    if pad:
        from scipy.signal import resample_poly
        values = resample_poly(values, 1, hz//2048)[2048:-2048].astype('<f4')
    return values, hz, flags

def run(args):
    if args.out.exists():
        raise FileExistsError('Choose a new output file.')
    if args.deps:
        sys.path.insert(0, str(args.deps.resolve(strict=True)))
    import h5py
    import numpy as np
    with h5py.File(args.h1, 'r') as h, h5py.File(args.l1, 'r') as l:
        left, hz, a = load(h,'H1',args.gps,args.seconds,np)
        right, other, b = load(l,'L1',args.gps,args.seconds,np)
    if hz != other:
        raise ValueError('Input sample rates differ.')
    with args.out.open('xb') as f:
        np.savetxt(f, np.stack([left, right], axis=1), fmt='%.17g', delimiter=',', header='H1,L1', comments='')
    print(json.dumps(dict(gps=args.gps, seconds=args.seconds, inputHz=hz, rate=len(left)//args.seconds,
                          failedSeconds=dict(H1=a, L1=b), samples=len(left))))

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='Pair local GWOSC H1, L1 strain archives by GPS time.')
    ap.add_argument('h1', type=Path)
    ap.add_argument('l1', type=Path)
    ap.add_argument('--gps', type=int, required=True)
    ap.add_argument('--seconds', type=int, choices=[32, 96], default=32)
    ap.add_argument('--deps', type=Path)
    ap.add_argument('--out', required=True, type=Path)
    try:
        run(ap.parse_args())
    except Exception as exc:
        print(json.dumps({'error': type(exc).__name__, 'message': str(exc)}), file=sys.stderr)
        raise SystemExit(2)
