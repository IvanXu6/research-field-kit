"""Reference scouting through public OpenAlex records. No user credentials. Python 3.10+."""
from pathlib import Path
from urllib.parse import unquote,quote
from datetime import datetime,timezone
from collections import Counter,defaultdict
import argparse,re,json,sys,time,unicodedata,csv
BASE="https://api.openalex.org/works"
FIELDS="id,title,doi,publication_year,type,is_retracted,cited_by_count"
def norm(value):
    if not value:return ""
    v=re.sub(r'^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)','',str(value).strip(),flags=re.I)
    v=unquote(v).strip().lower()
    if not re.fullmatch(r'10\.\d{4,9}/[^\s\x00-\x1f"<>?#]+',v):raise ValueError("需要完整有效的 DOI 或 DOI 网址")
    return v
def wordset(t):
    terms=re.findall("[a-z0-9]+",t.casefold())
    return {s[:-1] if s.endswith('s') and len(s)>4 else s for s in terms if s not in ('a','and','for','the','or','in','on','an','of','to','with','by','from','across','is','as','at','its')}
def short(v):
    s=v.split("/")[-1]
    if not re.fullmatch("W[0-9]+",s):raise ValueError("OpenAlex 条目标识异常")
    return s
def thin(w):
    d={k:short(w[k]) if k=='id' else w.get(k) for k in FIELDS.split(',')}
    try:d['doi']=norm(d['doi'])
    except ValueError:
        d['doi_check']=d['doi']
        d['doi']=""
    return d
def dedup(items):
    # Same DOI, or same provider ID if the DOI was absent. Similar titles remain separate.
    out=[];seen=set()
    for x in items:
        key=x.get('doi') or x['id']
        if key not in seen:out.append(x);seen.add(key)
    return out
def choose(seed,lists,query,limit=10):
    def score(t):
        return (-len(wordset(t.get('title') or '')&wordset(query)),-(t.get('cited_by_count')or 0),t['id'])
    def keep(x):return x['id']!=seed['id'] and not (seed['doi'] and x['doi']==seed['doi'])
    free=dedup([x for x in lists['search'] if keep(x)])[:limit]
    pool=sorted([x for name in ('references','citations') for x in lists[name] if keep(x)],key=score)
    return {'search':free,'links':dedup(pool)[:limit]}
def near_titles(items):
    out=defaultdict(set)
    for t in items:
        if not t.get('title'):continue
        k=re.sub(r'[\W_]+','',unicodedata.normalize("NFKC",t['title']).casefold())
        if k:out[k].add(t['doi'] or t['id'])
    return [sorted(g)for g in out.values() if len(g)>1]
def public_search(doi,query,dest):
    try:
        import requests
    except ImportError as e:
        raise ValueError("Online search requires pip install -r requirements.txt") from e
    root=Path(dest)
    if root.exists():raise ValueError("输出路径已存在。请给这次调查一个新目录。")
    if not query.strip() or len(query)>350:raise ValueError("请提供不超过 350 字符的公开检索词")
    doi=norm(doi)
    if not doi:raise ValueError("请输入种子论文 DOI")
    log=[]
    def api(suffix,params):
        time.sleep(.45)
        for attempt in range(3):
            try:
                r=requests.get(BASE+suffix,params=params,headers={"User-Agent":"Research-Field-Kit-Neighbours/0.1"},timeout=(8,30),allow_redirects=False)
                log.append({"url":r.url,"http":r.status_code,"date":r.headers.get('date')})
                if r.status_code>=500 and attempt<2:time.sleep(1.6*(attempt+1));continue
                if r.status_code!=200:raise ValueError(f"OpenAlex 返回 {r.status_code}。请检查检索式或稍后重试。")
                return r.json()
            except requests.RequestException as e:
                if attempt==2:raise ValueError("OpenAlex network error") from e
                time.sleep(1.7*(attempt+1))
    start=api('/https://doi.org/'+quote(doi,safe="/.:_-"),{})
    seed=thin(start)
    if seed['doi']!=doi:raise ValueError("种子 DOI 不同，请先查正式版本")
    refs=[short(s) for s in start['referenced_works']]
    allrows={};sizes={}
    for name,params in [('search',{'search':query}),('citations',{'filter':'cites:'+seed['id'],'sort':'cited_by_count:desc'})]:
        v=api('',dict(**params,per_page=100,select=FIELDS))
        allrows[name]=[thin(w) for w in v['results']]
        sizes[name]=v['meta']['count']
    sizes['references']=len(refs)
    prior=[]
    for i in range(0,min(len(refs),100),50):
        chunk=refs[i:i+50]
        v=api('',dict(filter='openalex_id:'+'|'.join(chunk),per_page=50,select=FIELDS))
        prior.extend(thin(w) for w in v['results'])
    allrows['references']=prior
    snap=dict(version='0.1.0',when=datetime.now(timezone.utc).isoformat(),query=query,seed=seed,
              sizes=sizes,unresolved_references=sorted(set(refs[:100])-{r['id']for r in prior}),
              lists=allrows,requests=log)
    root.mkdir(parents=True)
    (root/'source.json').write_text(json.dumps(snap,ensure_ascii=False,indent=1)+'\n',encoding='utf8')
    return snap
def flat(snap):
    return [a for xs in snap['lists'].values() for a in xs]
def title_rank(snap,options):
    return choose(snap['seed'],snap['lists'],snap['query'],options)
def make(snap,dest,limit=10):
    root=Path(dest)
    picks=title_rank(snap,limit)
    allhits=flat(snap)
    counts=Counter(x['doi'] or x['id'] for x in allhits)
    out=dict(picks=picks,returned={k:len(v)for k,v in snap['lists'].items()},available=snap['sizes'],
             records=len(allhits),unique=len(counts),title_alerts=near_titles(allhits),
             check_identifier=sorted({r["id"] for r in allhits if r.get("doi_check")}),fictional=bool(snap.get('fictional')))
    root.mkdir(parents=True,exist_ok=True)
    for name in ('shortlist.json','reading.csv'):
        if (root/name).exists():raise FileExistsError("请指定新目录："+str(root))
    (root/'shortlist.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    def safe(s):
        x=' '.join(str(s if s is not None else '').split())
        return "'"+x if x.lstrip('\ufeff').startswith(('=','-','+','@')) else x
    with (root/'reading.csv').open('w',encoding='utf-8-sig',newline='')as f:
        w=csv.writer(f)
        w.writerow(['method','rank','title','publication_year','DOI','record','retracted','origin','read','decision'])
        for k,items in picks.items():
            for i,r in enumerate(items,1):
                via=','.join(z for z in ('search','references','citations') if r in snap['lists'][z])
                w.writerow([k,i,safe(r.get('title')),safe(r['publication_year']),safe(r['doi']),
                     'sample-'+short(r['id']) if snap.get('fictional') else 'https://openalex.org/'+short(r['id']),safe(r['is_retracted']),via,'',''])
    return out
def main():
    ap=argparse.ArgumentParser(description="按一篇公开论文的 DOI 找两组可读候选")
    ap.add_argument('--doi');ap.add_argument('--query')
    ap.add_argument('--snapshot',type=Path);ap.add_argument('--out',type=Path,required=True)
    args=ap.parse_args()
    if bool(args.snapshot)==bool(args.doi) or bool(args.query)!=bool(args.doi):
        ap.error('使用 --snapshot 回放，或 --doi 及 --query 联网查询')
    if args.out.exists():ap.error('请使用新输出目录')
    try:
        snap=json.loads(args.snapshot.read_text(encoding='utf-8-sig')) if args.snapshot else public_search(args.doi,args.query,args.out)
        result=make(snap,args.out)
        print(json.dumps({k:v for k,v in result.items() if k!="picks"},ensure_ascii=False))
    except (ValueError,KeyError,TypeError,OSError,AttributeError)as e:
        print("未生成完整候选单。",e,file=sys.stderr);return 2
    return 0
if __name__=='__main__':sys.exit(main())
