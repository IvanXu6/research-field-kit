"""Pair Desk: turn two views of one choice into auditable cases. Python 3.10+."""
from pathlib import Path
from collections import Counter, defaultdict
from hashlib import sha256
import json, csv, sqlite3, argparse, sys, os, uuid, shutil

HERE = Path(__file__).resolve().parent
VERSION = "0.1.0"
TITLES = {"flip":"胜者互换","one_tie":"单次平局","both_tie":"两次平局","steady":"仍选同一份",
          "missing":"缺一次记录","loss":"由对变错","gain":"由错变对","keep":"保持正确",
          "miss":"两次都错","unscored":"缺参考答案"}
PICKS = {"left","right","tie"}
def clean(item, field, empty=False):
    v=item.get(field, "") if empty else item.get(field)
    if not isinstance(v,str) or "\0" in v or (not empty and (not v.strip() or v!=v.strip())):
        raise ValueError(f"{field} 需要{'文本' if empty else '无首尾空格的非空字符串'}")
    return v
def nodups(items):
    obj={}
    for k,v in items:
        if k in obj:raise ValueError(f"字段重复 {k}")
        obj[k]=v
    return obj
def rows(path):
    p=Path(path)
    with p.open(encoding="utf-8-sig",newline="") as f:
        if p.suffix.lower()==".csv":
            table=csv.DictReader(f,strict=True)
            if not table.fieldnames or len(set(table.fieldnames))!=len(table.fieldnames):
                raise ValueError("表头为空或重复")
            for r in table:
                if None in r or any(x is None for x in r.values()):raise ValueError(f"第 {table.line_num} 行列数不符")
                yield table.line_num,r
        elif p.suffix.lower() in (".jsonl",".ndjson"):
            for j,line in enumerate(f,1):
                if not line.strip():continue
                try:r=json.loads(line,object_pairs_hook=nodups)
                except ValueError as e:raise ValueError(f"第 {j} 行 JSON – {e}") from e
                if not isinstance(r,dict):raise ValueError(f"第 {j} 行需要对象")
                yield j,r
        else:raise ValueError("请使用 UTF-8 CSV 或 JSONL")
def common(d):
    return {key:clean(d,key,True) for key in ("group","task","prompt","question","note","match","slice")}
def stamp(x):
    return sha256(json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()).hexdigest()
def finish(items,mode):
    if not items: raise ValueError("没有可核对的记录")
    byid={i["id"]:i for i in items}
    if len(byid)!=len(items):raise ValueError("重复编号")
    for i in items:
        if i["match"] and (i["id"]==i["match"] or i["match"] not in byid or byid[i["match"]]["match"]!=i["id"]):
            raise ValueError("指明的对照必须是两条互相指定的不同记录")
    return dict(version=VERSION,mode=mode,dataset_sha256=stamp([mode,items]),counts=dict(Counter(t['result'] for t in items)),
                groups=len({r['group'] for r in items if r['group']}),items=items)
def swaps(records):
    pairs=defaultdict(dict)
    for num,record in records:
        key=clean(record,"case_id")
        order=clean(record,"order")
        if order not in ("AB","BA") or order in pairs[key]:
            raise ValueError(f"{key} 第 {num} 行顺序错误或重复。每组最多一次 AB、一次 BA")
        left,right,pick=[clean(record,f) for f in ("left","right","pick")]
        if left==right or pick not in PICKS:raise ValueError(f"{key} 无法解析两份答案或判断")
        a,b=(left,right) if order=="AB" else (right,left)
        text_left,text_right=[clean(record,f,True) for f in ("text_left","text_right")]
        ta,tb=(text_left,text_right) if order=="AB" else (text_right,text_left)
        ca,cb=[clean(record,f,True) for f in ("evidence_left","evidence_right")]
        if order=="BA":ca,cb=cb,ca
        meta=dict(id=key,**common(record),a=a,b=b,ta=ta,tb=tb,ca=ca,cb=cb)
        who=None if pick=="tie" else left if pick=="left" else right
        view=dict(order=order,pick=pick,winner=who,row=num,where=clean(record,"source",True) or str(num))
        pairs[key][order]=(meta,view)
    items=[]
    for k in sorted(pairs):
        d=pairs[k]
        values=[d[x] for x in ("AB","BA") if x in d]
        meta=values[0][0]
        if not all(m==meta for m,_ in values):
            raise ValueError(f"{k} 换序时答案标识、正文或条件不一致，请先查连接键")
        views=[u for _,u in values]
        if len(views)<2:kind="missing"
        else:
            a,b=[s['winner'] for s in views]
            if a==b:kind="both_tie" if a is None else "steady"
            else:kind="one_tie" if None in (a,b) else "flip"
        items.append(dict(**meta,views=views,result=kind))
    return finish(items,"swap")
def handoffs(records):
    items=[]
    for num,r in records:
        key=clean(r,"case_id")
        old,new=[clean(r,f) for f in ("before","after")]
        answer=clean(r,"reference",True)
        if answer and (answer!=answer.strip() or not answer.strip()):raise ValueError(f"{key} 参考含首尾空格")
        outcome={(True,False):"loss",(False,True):"gain",(True,True):"keep",(False,False):"miss"}
        alt=clean(r,"alternate",True)
        if alt and (alt!=alt.strip() or not alt.strip()):raise ValueError(f"{key} 备用答案含首尾空格")
        items.append(dict(id=key,**common(r),a=old,b=new,answer=answer,alternative=alt,
                 changed=outcome[alt==answer,new==answer] if alt and answer else "",
                views=[dict(row=num,where=clean(r,"source",True) or str(num))],
                result=outcome[old==answer,new==answer] if answer else "unscored"))
    return finish(sorted(items,key=lambda t:t["id"]),"handoff")
def build(records,mode):
    if mode not in ("swap","handoff"):raise ValueError("未知的复查方式")
    return (swaps if mode=="swap" else handoffs)(records)
def render(data,title):
    # All user-supplied content is JSON text here, and DOM text nodes in the viewer.
    body=json.dumps({"desk":data,"heading":title,"labels":TITLES},ensure_ascii=False,separators=(",",":"))
    for raw,safe in [("<",r"\u003c"),(">",r"\u003e"),("&",r"\u0026"),("\u2028",r"\u2028"),("\u2029",r"\u2029")]:
        body=body.replace(raw,safe)
    html=(HERE/"viewer.in.html").read_text(encoding="utf8")
    if html.count("@@DATA@@")!=1:raise ValueError("模板错误")
    return html.replace("@@DATA@@",body)
def database(data,file):
    dest=Path(file)
    if dest.exists():raise FileExistsError(str(dest))
    db=sqlite3.connect(dest)
    try:
        db.execute("""create table cases (case_id text primary key, outcome text not null,
                 condition text, group_id text, prompt text, stratum text, other_case text, first_source text, second_source text)""")
        db.executemany("insert into cases values(?,?,?,?,?,?,?,?,?)",
           [(x['id'],x['result'],x['task'],x['group'],x['prompt'],x['slice'],x['match'] or None,
             x['views'][0]['where'], x['views'][1]['where'] if len(x['views'])>1 else None) for x in data['items']])
        db.execute("create index by_outcome on cases(outcome,condition)")
        db.execute("create index by_group on cases(group_id)")
        db.commit()
    finally:db.close()
def save(data,destination,title="翻一对",db=False):
    d=Path(destination)
    if d.exists():raise ValueError("输出位置已存在，请指定新目录")
    d.parent.mkdir(parents=True,exist_ok=True)
    # Keep the destination's folder policy on Windows. mkdtemp uses an owner-only DACL.
    tmp=d.parent/(".paired-"+uuid.uuid4().hex)
    tmp.mkdir(mode=0o777 if os.name=="nt" else 0o700)
    try:
        (tmp/"index.html").write_text(render(data,title),encoding="utf8",newline="\n")
        (tmp/"summary.json").write_text(json.dumps({k:v for k,v in data.items() if k!="items"} | {"cases":len(data['items'])},
                                               ensure_ascii=False,indent=2)+"\n",encoding='utf8')
        if db:database(data,tmp/"cases.db")
        tmp.rename(d)
    finally:
        if tmp.exists():shutil.rmtree(tmp)
def main():
    ap=argparse.ArgumentParser(description="把交换顺序的评审或两版决定做成独立离线复查页")
    ap.add_argument("mode",choices=("swap","handoff"))
    ap.add_argument("file",type=Path)
    ap.add_argument("--out",type=Path,help="新的本机目录。省略时仅打印汇总")
    ap.add_argument("--title",default="我的复查")
    ap.add_argument("--sqlite",action="store_true",help="同时写入精简的 SQLite 索引")
    args=ap.parse_args()
    if args.sqlite and not args.out:ap.error("--sqlite 需要 --out")
    try:
        data=build(rows(args.file),args.mode)
        if args.out:save(data,args.out,args.title,args.sqlite)
        print(json.dumps({"cases":len(data["items"]),"groups":data["groups"],"counts":data["counts"],"dataset_sha256":data['dataset_sha256']}))
    except (ValueError,OSError,csv.Error,sqlite3.Error) as e:
        print(f"未生成结果。{e}",file=sys.stderr);return 2
    return 0
if __name__=="__main__":sys.exit(main())
