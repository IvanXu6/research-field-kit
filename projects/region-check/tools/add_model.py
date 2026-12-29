"""Bundle the verified fp32 model for offline Worker inference in a file:// page."""
from pathlib import Path
from base64 import b64encode
from hashlib import sha256,sha512
import re,json,tarfile,sys
import argparse
APP=Path(__file__).resolve().parent.parent
OUT=APP/'assets'
ALLOWED={'04b17d735749382382582c184b95a5c1962463fb17552e56ede604e9672ca367',
         '21b6ba8fc56a415cb11c3b1bec6c6d9471a64535132e612c758c447c6f4c1a65'}
RUNTIME='Ud/+EBo6mhuaQWt/OjaOk0iNWjXqJoeeMFr6xQEERZdIZH2OWpGzuujz7lfuOBjUa6TEE/sc4nb7Da5dNL34fg=='
def blob(f):return b64encode(f).decode('ascii')
def pack():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("weights",type=Path,help="Checked ONNX export")
    parser.add_argument("ort",type=Path,help="Original ORT Web tgz, v1.22.0")
    args=parser.parse_args()
    package=args.ort
    if blob(sha512(package.read_bytes()).digest())!=RUNTIME:raise ValueError("Unrecognized runtime")
    with tarfile.open(package) as tg:
        def part(name):return tg.extractfile('package/dist/'+name).read()
        ort=re.sub(r'(?m)^//# sourceMappingURL=.*$','',part('ort.wasm.min.js').decode('utf8'))
        mod=part('ort-wasm-simd-threaded.mjs').decode('utf8')
        wasm=part('ort-wasm-simd-threaded.wasm')
    weights=args.weights.read_bytes()
    digest=sha256(weights).hexdigest()
    if digest not in ALLOWED:raise ValueError('Unrecognized ONNX export. See MODEL.md for supported versions.')
    out=OUT/'model.js'
    with out.open('xb') as f:
        f.write(b'// DINOv2-S/14 from facebook/dinov2-small with bundled input normalization. ORT Web 1.22.0. See licenses.\n')
        f.write(b'window.RegionNet=')
        data=dict(ort=ort,mod=mod,weightHash=digest,wasmHash=sha256(wasm).hexdigest())
        f.write(json.dumps(data,separators=(',',':')).encode()[:-1])
        for name,buf in [('wasm',wasm),('weights',weights)]:
            f.write(b',"'+name.encode()+b'":[')
            size=3*2**18
            for i in range(0,len(buf),size):
                if i:f.write(b',\n')
                f.write(b'"'+b64encode(buf[i:i+size])+b'"')
            f.write(b']')
        f.write(b'};\n')
    (OUT/'optional.js').write_text('window.RegionReady=true;\n','utf8')
    print(out.name,out.stat().st_size,sha256(out.read_bytes()).hexdigest())
if __name__=='__main__':pack()
