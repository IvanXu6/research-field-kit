"""Build a stand-alone browser editor. No package manager or local server."""
import argparse
import base64
from hashlib import sha256
import gzip
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parent
WEB=ROOT/"web"


def plain(path):
    return (WEB/path).read_text(encoding="utf-8")


def b64(data):
    return base64.b64encode(data).decode("ascii")


def subst(text, old, new, n=1):
    if text.count(old)!=n:
        raise ValueError("源码结构改变，请复查打包步骤 "+old)
    return text.replace(old,new)


def bundle(parts):
    files={**parts}
    for key,source in (("sample","moving.mp4"),("captions","moving.srt"),("seed","review.yuguang.json")):
        files[key]=(ROOT/"examples"/source).read_bytes()
    if json.loads(files["seed"])["source_sha256"]!=sha256(files["sample"]).hexdigest():
        raise ValueError("请用同一份原片重新生成示例草稿。")
    modules={k:plain(k+".mjs") for k in ("main","media","source","mp4","edit","rank","ui")}
    for src,ids in {"main":["ui","edit","media","rank"],"media":["edit","mp4","source"]}.items():
        for k in ids:
            modules[src]=subst(modules[src],"./"+k+".mjs","%%"+k+"%%")
    modules["media"]=subst(subst(modules["media"],"./scan.js","%%scan%%"),"../examples/moving.mp4","%%sample%%")
    if parts:
        detector=subst(plain("detect.mjs"),"./source.mjs","%%source%%")
        detector=subst(detector,"./lib/vision_bundle.mjs","%%bundle%%")
        detector=subst(detector,"const root=new URL('./lib/',import.meta.url).href;","")
        detector=subst(detector,"await FilesetResolver.forVisionTasks(root+'wasm')",
                       "{wasmLoaderPath:'%%glue%%',wasmBinaryPath:'%%binary%%'}")
        modules["detect"]=subst(detector,"root+'face_landmarker.task'","'%%model%%'")
        modules["wsource"]=modules["source"]
        modules["media"]=subst(modules["media"],"{type:'scan',file,","{type:'scan',parts:globalThis.portableParts,file,")
        modules["scan"]=subst(plain("scan.js"),"lib=await import('./detect.mjs');",r"""
          const parts=data.parts;
          const detect=parts.detect.replaceAll(/%%([a-z0-9]+)%%/g,(_,id)=>URL.createObjectURL(parts[id]));
          lib=await import(URL.createObjectURL(new Blob([detect],{type:'text/javascript'})));
        """)
    else:
        modules["scan"]="onmessage=()=>postMessage({type:'failure'});"
    app=subst(modules["main"],"../examples/review.yuguang.json","%%seed%%")
    app=subst(app,"../examples/moving.srt","%%captions%%")
    modules["main"]=app
    files.update({k:v.encode("utf8") for k,v in modules.items()})
    payload=json.dumps({k:b64(gzip.compress(v,compresslevel=6,mtime=0)) for k,v in files.items()},separators=(",",":"))
    page=plain("index.html")
    loader=plain("boot.js")
    digest=b64(sha256(loader.encode("utf8")).digest())
    csp=("default-src 'none'; script-src 'sha256-"+digest+"' 'wasm-unsafe-eval' blob:; worker-src blob:; "
         "style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; "
         "connect-src blob:; base-uri 'none'; form-action 'none'; object-src 'none'")
    styles=plain("style.css")+"""
#unzip{position:fixed;z-index:100;inset:0;background:#f5f5ee;display:grid;place-items:center;text-align:center;padding:26px;color:#15483d;font-size:17px;font-weight:650}
#guide a{color:var(--teal);text-underline-offset:3px}
"""
    page=subst(page,'<link rel="stylesheet" href="style.css">',
               '<meta http-equiv="Content-Security-Policy" content="'+csp+'">\n<style>'+styles+'</style>')
    page=subst(page,'mark.svg','data:image/svg+xml;base64,'+b64((WEB/'mark.svg').read_bytes()),2)
    page=subst(page,'<script type="module" src="main.mjs"></script>','')
    page=subst(page,'<body>','<body inert>\n<div id="unzip">正在这台电脑上打开余光…</div>')
    if parts:
        more="""<details><summary>本机模型与许可</summary>
        <p>Google MediaPipe Tasks Vision 1.5.0 与 Face Landmarker。加载器关闭运行统计，资源使用本页内存地址。
        <a id="lic" download="LICENSE.txt">许可文本</a> · <a id="notice" download="NOTICE.txt">第三方声明</a></p></details>"""
        page=subst(page,'</dialog>\n<dialog id="framer"',more+'\n</dialog>\n<dialog id="framer"')
    page=subst(page,'</body>','<script id="data" type="application/json">'+payload+'</script>\n<script type="module">'+loader+'</script>\n</body>')
    return page.encode("utf8")


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out",type=Path,required=True)
    ap.add_argument("--download",action="store_true",help="download only the two pinned MediaPipe inputs")
    ap.add_argument("--runtime",type=Path,help="tasks-vision-1.5.0.tgz")
    ap.add_argument("--model",type=Path,help="face_landmarker.task, float16 version 1")
    args=ap.parse_args()
    if args.out.exists() or args.out.is_symlink() or args.out.suffix.lower()!=".html":
        ap.error("请选择新的 .html 文件名。")
    try:
        if args.download or args.runtime or args.model:
            from vision_assets import prepare
            parts=prepare(args.runtime,args.model,download=args.download)
        else:
            parts={}
        html=bundle(parts)
        with args.out.open("xb") as f:
            f.write(html)
    except (OSError,ValueError) as e:
        ap.error(str(e))
    print(json.dumps({"file":args.out.name,"vision":bool(parts),"bytes":len(html),"sha256":sha256(html).hexdigest()}))


if __name__=="__main__":
    main()

