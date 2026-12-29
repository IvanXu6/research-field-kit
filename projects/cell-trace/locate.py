"""Word boxes for local table review. Horizontal text only."""
import re,unicodedata
from collections import namedtuple
from pypdfium2 import raw
def screen(box,rot,dim):
    a,b,c,d=dim
    l,t,r,h=box
    if rot==0:return l-a,d-h,r-a,d-t
    if rot==90:return t-b,l-a,h-b,r-a
    if rot==180:return c-r,t-b,c-l,h-b
    if rot==270:return d-h,c-r,d-t,c-l
    raise ValueError('Rotation not supported')
Box=namedtuple('Box','s l t r b')
num=re.compile(r'^[+\-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?%?$')
def norm(s):return unicodedata.normalize('NFKC',s).translate(str.maketrans('−‒‐–∆','----Δ')).casefold().replace('\u00ad','').strip()
def literal(s):return norm(s).replace(' ','')
def x(w):return (w.l+w.r)/2
def y(w):return (w.t+w.b)/2
def rect(w):return [round(z,3) for z in w[1:]]
def merge(seq):
    return Box(' '.join(i.s for i in seq),min(i.l for i in seq),min(i.t for i in seq),max(i.r for i in seq),max(i.b for i in seq))
def words(pdf,i):
    page=pdf[i]
    obj=page.get_textpage()
    try:
        rot,dim=page.get_rotation(),page.get_bbox()
        buf=[]; out=[]
        def emit():
            if not buf:return
            block=merge(buf)
            out.append(block._replace(s=''.join(q.s for q in buf)));buf.clear()
        if obj.count_chars()>80000:raise ValueError('Too much text on this page')
        for j in range(obj.count_chars()):
            c=raw.FPDFText_GetUnicode(obj,j)
            if c<32 or c>0x10ffff or 0xd800<=c<=0xdfff or chr(c).isspace():
                emit();continue
            a,b,r,d=screen(obj.get_charbox(j),rot,dim)
            if r<=a or d<=b:continue
            w=Box(chr(c),a,b,r,d)
            if buf:
                last=buf[-1]
                if w.l<last.l-2 or w.l-last.r>max(1.35,.37*max(last.b-last.t,w.b-w.t)) or abs(y(last)-y(w))>max(3,.65*(last.b-last.t)):emit()
            buf.append(w)
        emit()
        repaired=[]
        for w in out:
            if repaired:
                a=repaired[-1]
                if (re.fullmatch(r'[+-]?[0-9,]+[.]',norm(a.s)) and re.fullmatch(r'[0-9]+%?',w.s)
                        and abs(y(a)-y(w))<1.75 and -0.5<w.l-a.r<2.6):
                    repaired[-1]=merge([a,w])._replace(s=a.s+w.s)
                    continue
            repaired.append(w)
        return sorted(repaired,key=lambda w:(w.t,w.l))
    finally:
        obj.close();page.close()
def phrases(ws,key):
    target=literal(key)
    out=[]
    for a in ws:
        if not target.startswith(literal(a.s)):continue
        track=[a]
        while track:
            w=merge(track)
            if literal(w.s)==target:
                out.append(w);break
            if len(track)>12 or not target.startswith(literal(w.s)):break
            peers=[b for b in ws if w.r-0.75<=b.l<=w.r+12 and b.r>w.r+.1 and abs(y(b)-y(w))<=3.2]
            if not peers:break
            track.append(min(peers,key=lambda b:b.l))
    return out
def row_col(ws,r,c):
    # Find a cross under a column label and to the right of a row label.
    left=phrases(ws,r.split(' / ')[-1]);top=phrases(ws,c.split(' / ')[-1])
    values=[w for w in ws if num.fullmatch(literal(w.s))]
    if len(left)*len(top)>1200:raise ValueError('Too many intersections. Use more specific labels.')
    hits=[]
    for a in left:
        for b in top:
            if y(a)-y(b)<3:continue
            for v in values:
                if v.l<a.r-1 or abs(y(v)-y(a))>3.4 or abs(x(v)-x(b))>max(12,(b.r-b.l)*.67):continue
                dist=abs(x(v)-x(b))+2*abs(y(v)-y(a))
                hits.append((dist,abs(y(a)-y(b)),y(v),x(v),v,a,b))
    return sorted(hits)
