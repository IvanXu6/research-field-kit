"""Optional local preparation of MediaPipe Tasks Vision and Face Landmarker.

No installation takes place. Only two pinned upstream inputs are read. The
model and runtime are omitted from this source tree. Their license and notice
are kept in the optional HTML made by the local user.
"""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import tarfile
from urllib.request import urlopen

RUNTIME = ("https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.5.0.tgz",
           19119284, "a7c5ae711487d0d68b30d8d725d8fd468f89b3573a80d37d22879cab57db1350")
MODEL = ("https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
         3758596, "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff")


def verified(source, local: Path | None):
    url, size, digest = source
    with (local.open("rb") if local else urlopen(url, timeout=60)) as stream:
        data=stream.read(size+1)
    if len(data)!=size or sha256(data).hexdigest()!=digest:
        raise ValueError(f"输入版本或摘要不对，未处理 {url.split('/')[-1]}")
    return data


def disable_metrics(data):
    # Preserve the public inference interface and the original WASM. Disable
    # metrics transport and enqueueing before generating the local page.
    s=data.decode('utf-8')
    a=s.index('kh=class{constructor(t){this.j=[],this.o=new ph,')
    b=s.index('function Lh(t,e){var r=new fh;')
    c=s.index('function xh(t,e){var r={V:e.V-t.i.V')
    k=s.index('e?.("net-send-failed",t)})}}}',a)+len('e?.("net-send-failed",t)})}}}')
    if not (a<k<=b<c and 'odml.pa.googleapis.com' in s[a:b]):
        raise ValueError("运行库结构已改变。")
    s=s[:a]+'kh=class{close(){}flush(){}}'+s[k:b]+'function Lh(t,e){}'+s[c:]
    if 'odml.pa.googleapis.com' in s:
        raise ValueError("没有关掉统计发送。")
    notice='/* Yuguang offline edition, modified 2026-12-28. Disabled the MediaPipe Tasks metrics queue and transport. Original notices in LICENSE and NOTICE. */\n'
    modified=(notice+s).encode('utf8')
    if sha256(modified).hexdigest()!='7dafac434cc189ce543915221dd7ef631cff5a4fc0e13c38c53683bfd99043be':
        raise ValueError("修改后的加载器与已核对版本不一致。")
    return modified


def prepare(runtime=None, model=None, *, download=False):
    if (not download and (not runtime or not model)) or (download and (runtime or model)):
        raise ValueError("用 --download 下载固定的两项，或同时提供 --runtime 和 --model 本地文件。")
    tar=verified(RUNTIME,runtime)
    parts={"model":verified(MODEL,model)}
    members={"lic":"LICENSE","notice":"NOTICE","bundle":"vision_bundle.mjs",
             "glue":"wasm/vision_wasm_internal.js","binary":"wasm/vision_wasm_internal.wasm"}
    with tarfile.open(fileobj=BytesIO(tar),mode="r:gz") as src:
        for key,name in members.items():
            with src.extractfile("package/"+name) as f:
                blob=f.read()
            parts[key]=disable_metrics(blob) if key=="bundle" else blob
    return parts

