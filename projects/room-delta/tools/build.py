"""Rebuild the offline page from source. No external downloads or inline event handlers."""
from pathlib import Path
from hashlib import sha256
from base64 import b64encode
import json,sys

D=Path(__file__).resolve().parent.parent
def txt(p):return (D/p).read_text("utf-8")
def digest(x):return b64encode(sha256(x.encode()).digest()).decode('ascii')

fixtures={s:txt('examples/'+s+'.csv') for s in ('approved','more','offset','missing','moved')}
js=txt('delta.js')+'\n;const fixtures='+json.dumps(fixtures,ensure_ascii=False).replace('<','\\u003c')+';\n'+txt('web/ui.js')
css=txt('web/style.css')
assert '</script' not in js.lower() and '</style' not in css.lower()
html=(txt('web/template.html').replace('__STYLE_HASH__',digest(css)).replace('__SCRIPT_HASH__',digest(js))
      .replace('__CSS__',css).replace('__JS__',js)).encode()
path=D/'index.html'
if '--check' in sys.argv:
    if path.read_bytes()!=html:raise SystemExit('index.html is out of date')
else:path.write_bytes(html)
print(len(html),sha256(html).hexdigest())
