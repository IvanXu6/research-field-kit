"""Only for the optional CPU environment. Exercise real HDF5 parsing and alignment."""
from pathlib import Path
import csv
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'model'))
import pair

if len(sys.argv)>1:
    sys.path.insert(0,str(Path(sys.argv[1]).resolve()))
import h5py
import numpy as np

def fixture(path, site, start):
    fs=4096
    with h5py.File(path,'w') as f:
        f['meta/Detector']=np.bytes_(site)
        f['meta/GPSstart']=start
        f['meta/Duration']=100
        t=np.arange(100*fs)/fs+start
        f['strain/Strain']=np.sin(2*np.pi*90*t)
        f['strain/Strain'].attrs.update(Xspacing=1/fs,Xstart=start)
        f['quality/simple/DQShortnames']=np.array([b'CBC_CAT1',b'DATA',b'CBC_CAT2'])
        f['quality/injections/InjShortnames']=np.array([b'NO_BURST_HW_INJ',b'NO_CBC_HW_INJ'])
        f['quality/simple/DQmask']=np.full(100,7)
        f['quality/injections/Injmask']=np.full(100,3)

with TemporaryDirectory() as d:
    root=Path(d)
    h,l=root/'h.h5',root/'l.h5'
    fixture(h,'H1',99)
    fixture(l,'L1',100)
    args=SimpleNamespace(h1=h,l1=l,gps=101,seconds=96,out=root/'pair.csv',deps=None)
    pair.run(args)
    with args.out.open(newline='') as f:
        stream=csv.reader(f)
        assert next(stream)==['H1','L1']
        n=0
        for row in stream:
            n+=1
            assert row[0]==row[1]
        assert n==196608
    with h5py.File(h,'r+') as f:
        f['quality/simple/DQmask'][5]=5
    args.out=root/'fail.csv'
    try:
        pair.run(args)
    except ValueError as exc:
        assert 'DATA' in str(exc)
        assert not args.out.exists()
    else:
        raise AssertionError('failed quality bit accepted')
    print('PASS: GPS alignment, resampling, explicit quality labels, failed DATA bit')
