"""Cell Trace. Show nearby numerical evidence to a reader and verify a returned location."""
from __future__ import annotations
from pathlib import Path
from importlib.metadata import version
import hashlib,base64,argparse,io,json,sys,math
import pypdfium2 as pdf
from locate import words,row_col,rect,literal,x,y,num
HERE=Path(__file__).resolve().parent
SCHEMA='cell-trace/v1'
def check(t,n):
    if not t:raise ValueError(n)
def valid(obj):
    check(type(obj)==dict and set(obj)=={'page','row','column','condition','claim'},'Invalid question fields')
    check(type(obj['page'])==int and 1<=obj['page']<=100000,'Bad page')
    for k in ('row','column','condition','claim'):
        s=obj[k]
        check(type(s)==str and s.strip()==s and len(s)<=180 and not any(ord(c)<32 for c in s),'Bad '+k)
        if k in ('row','column'):check(s and ' / ' not in s,'Use the leaf label in '+k+'. Put grouping context in --condition.')
def candidates(ts,row,col):
    # All plausible crossings. No ordering by the value being reviewed.
    pool={}
    hits=row_col(ts,row,col)
    for dist,dh,yy,xx,v,a,b in hits:
        if abs(x(v)-x(b))>max(6.5,.36*(b.r-b.l)):continue
        # Another nearer band with the same field often belongs to the current table.
        if any(a2==a and y(b)+5<y(b2)<y(a) and abs(x(b2)-x(b))<85 for *_,a2,b2 in hits):continue
        between=sorted([w for w in ts if w.l>a.r-.5 and w.r<v.l+.5 and abs(y(w)-y(v))<=3],key=x)
        # Avoid following a row of numbers into the label of a neighbouring table.
        seen_num=False
        split=False
        for word in between:
            if num.fullmatch(literal(word.s)):seen_num=True
            elif seen_num and any(c.isalpha() for c in word.s):split=True;break
        if split:continue
        k=(v.l,v.t,v.r,v.b)
        rank=dist+.004*dh
        if k not in pool or rank<pool[k][0]:pool[k]=(rank,v,a,b)
    out=[]
    for _,v,a,b in sorted(pool.values(),key=lambda r:(round(y(r[1])/4),x(r[1]))):
        out.append(dict(id=len(out)+1,value=v.s,cell=rect(v),row=rect(a),header=rect(b)))
    check(len(out)<=80,'Too many locations. Use more specific labels.')
    return out
def run(data,question,render=False):
    valid(question)
    check(data[:5]==b'%PDF-' and len(data)<=75000000,'Provide a PDF of up to 75 MB')
    number=question['page']
    doc=pdf.PdfDocument(data)
    picture=None
    try:
        check(number<=len(doc),'Page number exceeds document length')
        page=doc[number-1]
        try:
            size=list(map(float,page.get_size()))
            check(all(math.isfinite(n) and 1<n<=3000 for n in size),'Unusual page dimensions')
        finally:page.close()
        ws=words(doc,number-1)
        hits=candidates(ws,question['row'],question['column'])
        if render:
            page=doc[number-1]
            try:
                bmp=page.render(scale=2200/max(size),draw_annots=False)
                try:
                    datauri=io.BytesIO()
                    bmp.to_pil().convert('RGB').save(datauri,format='PNG')
                    picture='data:image/png;base64,'+base64.b64encode(datauri.getvalue()).decode('ascii')
                finally:bmp.close()
            finally:page.close()
    finally:doc.close()
    values={literal(v['value']) for v in hits}
    review=dict(schema=SCHEMA,source=hashlib.sha256(data).hexdigest(),size=size,question=question,
                pdfium_binding=version('pypdfium2'),candidates=hits,unique_readings=len(values),
                multiple_locations=len(values)<len(hits))
    return review,picture
def verify(data,record):
    check(type(record)==dict and record.get('schema')==SCHEMA,'Unknown record')
    check(set(record)=={'schema','source','question','mark','reason','pdfium_binding'},'Unexpected fields')
    check(record['source']==hashlib.sha256(data).hexdigest(),'Different PDF')
    check(type(record['reason'])==str and 1<=len(record['reason'].strip())<=330,'Give the condition or an explanation')
    info,_=run(data,record['question'])
    check(record['pdfium_binding']==info['pdfium_binding'],'Use the same pypdfium2 version to verify')
    mark=record['mark']
    if mark is None:return dict(source_matches=True,selected=False,candidates=len(info['candidates']),status='unresolved')
    check(type(mark)==dict and type(mark.get('id'))==int and mark in info['candidates'],'Location, labels or reading differ')
    return dict(source_matches=True,selected=True,value=mark['value'],cell=mark['cell'],
                status='position_reproduced',scope='Rechecks a location only. Review the table, heading, units and footnotes yourself.')
def page_html(info,picture):
    wire=json.dumps(info,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c').replace('>',r'\u003e').replace('&',r'\u0026')
    return (HERE/'review.html.in').read_text('utf-8').replace('@@IMAGE@@',picture).replace('@@INFO@@',wire)
def main():
    if hasattr(sys.stdout,'reconfigure'):sys.stdout.reconfigure(encoding='utf8')
    p=argparse.ArgumentParser(description=__doc__)
    cmd=p.add_subparsers(dest='action',required=True)
    for key in ['find','verify']:
        a=cmd.add_parser(key);a.add_argument('pdf',type=Path)
        if key=='find':
            a.add_argument('--page',type=int,required=True)
            a.add_argument('--row',required=True);a.add_argument('--column',required=True)
            a.add_argument('--condition',default='');a.add_argument('--claim',default='')
            a.add_argument('--out',type=Path)
        else:a.add_argument('record',type=Path)
    a=p.parse_args()
    check(a.pdf.stat().st_size<=75000000,'PDF too large')
    if a.action=='find':
        info,pic=run(a.pdf.read_bytes(),{k:getattr(a,k) for k in ['row','column','claim','condition','page']},bool(a.out))
        if a.out:
            check(a.out.suffix.lower()=='.html','Use a new .html output name')
            page=page_html(info,pic)
            with a.out.open('x',encoding='utf8',newline='\n') as f:f.write(page)
        answer=info
    else:
        check(a.record.stat().st_size<65536,'Record too large')
        answer=verify(a.pdf.read_bytes(),json.loads(a.record.read_text('utf-8-sig')))
    print(json.dumps(answer,indent=2,ensure_ascii=False,allow_nan=False))
if __name__=='__main__':
    try:main()
    except (OSError,ValueError,TypeError,RuntimeError,pdf.PdfiumError) as ex:
        print(str(ex)[:260],file=sys.stderr);raise SystemExit(2)
