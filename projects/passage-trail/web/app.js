'use strict'
;(()=>{
const isSmall=()=>window.matchMedia('(max-width: 780px)').matches
const fmt=(x,full=false)=>x?(full?x.slice(0,4)+' 年 ':'')+Number(x.slice(5,7))+' 月 '+Number(x.slice(8))+' 日':'日期未知'
const display={word:'字词',meaning:'AI 语义',mix:'综合'}
const hint={word:'适合人名、数字和术语',meaning:'在本机找不同说法的近义段落',mix:'合并字词与语义的排名'}
function pool(data,vectors){
 const engine=new LaterRank.Index(data,vectors),byDay=new Map(),info=new Map()
 for(const t of data.days)info.set(t.id,t)
 for(const [id,d] of data.docs.entries()){
  if(!byDay.has(d.day))byDay.set(d.day,[])
  byDay.get(d.day).push(id)
 }
 return {data,engine,byDay,info}
}
const shelf=pool(LOCAL_BOOK,LOCAL_VECTORS)
let bank=shelf,mine=null,model='word',view=null,seq=0,pending=false
let stack=[],files=[],lastQuery=''
function source(id){
 const place=id?.startsWith('imp-')?mine:shelf
 if(!place||!place.engine.byId.has(id))return
 const k=place.engine.byId.get(id),d=place.data.docs[k],day=place.info.get(d.day)
 return {k,d,place,day,title:day.name||fmt(day.date,true)}
}
const book=notebook(source,id=>goDocument(id),()=>!mine&&!view?.origin?view?.q||'':'')
function current(){
 return view?.rows?.[view.index]
}
function stop(){
 seq++
 if(pending)LocalBGE.close()
 pending=false;$('go').disabled=false;$('go').classList.remove('busy')
}
function setQuery(s){
 $('query').value=s;$('clear').hidden=!s
}
function changeMode(which){
 model=which
 for(const b of $('modes').children)b.setAttribute('aria-pressed',b.dataset.mode===model?'true':'false')
 $('hint').textContent=hint[model]
}
function showBank(){
 $('library').hidden=!mine
 if(!mine){$('library').replaceChildren();return}
 const root=$('library')
 const switcher=(where,label)=>{
  const b=btn('',()=>{if(bank!==where){bank=where;home();$('query').focus()}},label)
  b.setAttribute('aria-pressed',String(where===bank))
  return b
 }
 root.replaceChildren(switcher(shelf,E.section),switcher(mine,'我的文稿 · '+mine.data.days.length))
}
function translate(){
 const custom=bank!==shelf
 $('stats').textContent=custom?'本次导入　/　'+bank.data.days.length+' 份文稿':E.section+'　/　'+shelf.data.days.length+' '+E.unit
 $('slogan').textContent=custom?'翻翻自己的文稿':E.title
 $('lead').textContent=custom?'先找一段笔记，再用原话对照'+E.name+'里的记录。':E.lead
 $('query').placeholder=custom?'输入一个你关心的问题':window.innerWidth<556?'写下关键词或一段回忆':E.placeholder
 $('pickheading').textContent=custom?'已导入的文稿':'接着读'
 $('pickheading').nextElementSibling.textContent=custom?'本次打开有效':'三条手选线索'
 showBank()
}
function home(){
 stop();view=null;stack=[];lastQuery='';setQuery('');changeMode('word')
 document.body.classList.remove('active')
 $('work').hidden=true;$('picks').hidden=false
 $('rail').replaceChildren();$('reader').replaceChildren();$('notice').replaceChildren();$('tools').replaceChildren()
 translate()
 const out=$('stories')
 out.replaceChildren();out.classList.toggle('custom',bank===mine)
 if(bank===mine){
  for(const d of mine.data.days){
   const list=mine.byDay.get(d.id)
   out.append(btn('fileline',()=>goDocument(mine.data.docs[list[0]].id),ic('note'),el('b','',d.name),el('small','',list.length+' 段'),ic('right')))
  }
 }else for(const [i,t] of E.paths.entries()){
  const chip=el('span','chip',ic(t.icon),t.tag)
  const b=btn('story',()=>pathPage(i),el('span','by',chip,ic('right')),el('strong','',t.name),el('span','short',t.short))
  out.append(b)
 }
 window.scrollTo(0,0)
}
function prep(){
 document.body.classList.add('active');$('work').hidden=false;$('picks').hidden=true
 $('reader').hidden=true;$('rail').replaceChildren();$('reader').replaceChildren()
 $('tools').replaceChildren();$('notice').replaceChildren()
 $('work').classList.remove('empty','mobileDoc');translate()
}
function remember(){
 if(view){
  stack.push({state:view,y:window.scrollY})
  if(stack.length>10)stack.shift()
 }
}
function back(){
 stop()
 const prev=stack.pop()
 if(!prev){home();return}
 view=prev.state;bank=view.bank;setQuery(view.q);changeMode(view.mode);prep();render()
 window.scrollTo(0,prev.y)
}
function pathPage(n){
 stop();remember();bank=shelf;const t=E.paths[n];if(!t){home();return}
 setQuery(t.q);changeMode('word');prep()
 const rows=t.steps.map(([id,label,note])=>({id,label,note})).filter(x=>source(x.id))
 view={bank,kind:'path',q:t.q,name:t.name,rows,mode:model,n,index:0,limit:rows.length}
 render();window.scrollTo(0,0)
}
function goDocument(id){
 const x=source(id)
 if(!x)return
 stop();remember();bank=x.place;setQuery('');changeMode('word');prep()
 const rows=bank.byDay.get(x.d.day).map(k=>({id:bank.data.docs[k].id}))
 const index=rows.findIndex(r=>r.id===id)
 view={bank,kind:'doc',q:'',name:x.title,mode:model,rows,index,limit:Math.max(5,index+1)}
 render();window.scrollTo(0,0)
 if(isSmall())showMobileDoc()
}
function chronology(key,label,originId){
 if(!bank.engine.refs.has(key))return
 stop();remember();const indices=bank.engine.refs.get(key)
 const rows=indices.map(k=>({id:bank.data.docs[k].id})).sort((a,b)=>String(source(a.id).day.date||'9999').localeCompare(String(source(b.id).day.date||'9999')))
 const index=Math.max(0,rows.findIndex(x=>x.id===originId))
 const exact=key.startsWith('link:')?'同一链接':'同一来源'
 const count=new Set(indices.map(k=>bank.data.docs[k].day)).size
 setQuery(label);changeMode('word');prep()
 const name=exact+' · '+count+(bank===mine?' 份文稿':' '+E.unit)
 view={bank,kind:'same',q:label,name,rows,index,key,mode:model,limit:Math.max(6,index+1)}
 render();window.scrollTo(0,0)
}
const filterText={all:'全部',constraint:'限制与疑问',next:'下一步'}
const filters={all:()=>true,constraint:s=>/尚无|不支持|待证|不可|冻结|失效|反例|边界|失败|重合|未能|不能|不确定|不宜|未解决|不足|未通过|未发现|过度|误差|欠缺|限制|不稳定|疑问|不明|无效|缺少|风险|延误|例外|问题|暂无|退回|搁置|冲突|未达到|无法|未找到|已覆盖|不建议/.test(s),
 next:s=>/下一|重启|再试|待做|建议|继续|条件|下一轮|先做|先查|先把|先看|重做|复查|要验证|须|再考虑|之后|决定|待核|需要|仍需|优先|打算|待办|安排|明天|重开|触发/.test(s)}
function matches(d,q){
 const a=LaterRank.normal(d.body+' '+d.title)
 const keys=[...new Set(LaterRank.tokens(q))].filter(w=>Array.from(w).length>=2||/^\d$/.test(w))
 return keys.filter(w=>a.includes(w))
}
function taskInput(){
 const q=$('query').value.trim()
 if(!q){$('query').focus();$('hint').textContent='写一句话，也可以粘贴论文链接';return}
 return search(q,model)
}
function newSearch(q,mode,side,origin){
 remember();return search(q,mode,'all',side,origin,true)
}
async function search(q,method='word',filter='all',side=null,origin=null,resume=false){
 q=q.trim()
 if(!q){$('query').focus();return}
 stop();const token=seq
 if(!resume)stack=[]
 lastQuery=q;changeMode(method);setQuery(q);prep()
 const key=reference(q)
 if(!origin&&key&&bank.engine.refs.has(key)){view=null;return chronology(key,q)}
 const bookNow=bank
 const start=side==='shelf'?null:source(origin)?.day.date
 view={kind:'search',bank:bookNow,q,filter,side,origin,mode:method,index:0,limit:3,rows:[]}
 const here=view
 $('tools').append(btn('back',back,ic('left'),stack.length?'返回':'首页'))
 const docs=bank.data.docs
 const allow=filter==='all'&&!start?null:i=>{
  const day=bookNow.info.get(docs[i].day)
  if(start&&(!day.date||(side==='later'?day.date<=start:day.date>=start)))return false
  return filters[filter](docs[i].title+' '+docs[i].body)
 }
 const progress=message=>{if(seq===token)$('notice').replaceChildren(el('p','loading',message))}
 let v=null
 if(method!=='word'){
  try{
   pending=true;$('go').disabled=true;$('go').classList.add('busy')
   progress('正在本机读取中文模型，可随时切回字词。')
   if(!bookNow.engine.vec){
    const vectors=await encodeFiles(bookNow.data,(n,all)=>progress('在本机读入文稿　'+n+' / '+all),()=>seq===token)
    if(seq!==token)return
    bookNow.engine.vec=vectors
   }
   ;[v]=await LocalBGE.embed([LaterRank.prefix+q])
   if(seq!==token)return
  }catch(err){
   if(token!==seq)return
   here.fail=err.message.includes('1,600')?err.message:'本地中文模型未能完成。请确认已解压整个文件夹，或用新版 Edge 打开。'
   here.mode='word';changeMode('word')
  }finally{
   if(token===seq){pending=false;$('go').disabled=false;$('go').classList.remove('busy')}
  }
 }
 if(seq!==token)return
 const ranked=bookNow.engine.query(q,v,allow)
 here.ranked=ranked
 const ordered=ranked[here.mode]
 const picks=ordered.map(r=>({id:docs[r.id].id,val:r.val}))
 // Keep the ranking intact. If only isolated characters or embeddings match, ask before showing weak clues.
 here.rows=picks
 here.noAnchor=!picks.slice(0,3).some(x=>matches(source(x.id).d,q).length)
 if(key&&!origin&&!bookNow.engine.refs.has(key)){
  here.noLink=true;here.rows=[]
 }
 render()
 window.scrollTo(0,0)
}
function showMobileDoc(){
 $('work').classList.add('mobileDoc')
 $('reader').focus({preventScroll:true})
 $('reader').scrollIntoView({block:'start'})
}
function selected(i){
 if(!view||!view.rows[i])return
 view.index=i
 for(const b of $('rail').querySelectorAll('[data-row]'))b.setAttribute('aria-pressed',String(Number(b.dataset.row)===i))
 article()
 if(isSmall())showMobileDoc()
 else{
  const top=$('reader').getBoundingClientRect().top
  if(top<5||top>window.innerHeight*.7)$('reader').scrollIntoView({block:'start'})
  $('reader').focus({preventScroll:true})
 }
}
function highlight(s,q){
 const f=document.createDocumentFragment(),pieces=matches({body:s,title:''},q).sort((a,b)=>b.length-a.length).slice(0,22)
 if(!pieces.length){f.append(s);return f}
 const rx=new RegExp(pieces.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'giu')
 let j=0
 for(const m of s.matchAll(rx)){
  f.append(s.slice(j,m.index),el('mark','',m[0]));j=m.index+m[0].length
 }
 f.append(s.slice(j));return f
}
function brief(s,q){
 const t=LaterRank.normal(s),ix=matches({body:s,title:''},q).map(x=>t.indexOf(x)).sort((a,b)=>a-b)[0]||0
 const pos=ix<45?0:Math.max(0,ix-22)
 return highlight((pos?'…':'')+squeeze(s.slice(pos),93),q)
}
function render(){
 const t=view,find=t.kind==='search'
 $('tools').replaceChildren(btn('back',back,ic('left'),stack.length?'返回上页':'首页'))
 $('notice').replaceChildren();$('rail').replaceChildren();$('reader').replaceChildren()
 $('work').classList.remove('empty','mobileDoc')
 $('reader').hidden=true
 if(find){
  const list=el('div','filters');list.setAttribute('role','group');list.setAttribute('aria-label','筛选段落')
  for(const [k,name] of Object.entries(filterText)){
   const b=btn('',()=>search(t.q,t.mode,k,t.side,t.origin,true),name)
   b.setAttribute('aria-pressed',String(t.filter===k));list.append(b)
  }
  $('tools').append(list)
  if(t.fail)$('notice').append(el('p','advice',t.fail+' 目前显示字词结果。'))
  if(t.origin){
   const initial=source(t.origin)
   const lead=t.side==='shelf'?'用文稿对照'+E.name:t.side==='later'?'只读这一天之后的资料':'只读这一天之前的资料'
   $('notice').append(el('div','came',el('b','',lead),btn('link',()=>goDocument(t.origin),initial.title+' · 第 '+line(initial.d)+' 行',ic('open'))))
  }
  if(t.filter!=='all')$('notice').append(el('p','quiet',t.filter==='next'?'只查含“下一步、建议、重启”等提示语的段落，请核对实际条件。':'只查含“未通过、无法、风险”等提示语的段落，可能有遗漏。'))
  if(!t.rows.length||t.noAnchor&&!t.accepted){
   $('work').classList.add('empty')
   const message=t.noLink?'没有这条来源记录':t.rows.length?'只找到较弱的线索':'没有找到相符的段落'
   const lead=t.noLink?'可以改用论文标题、作者或关键词。':t.rows.length?'靠前的片段里没有连贯的共同词。可以改用更具体的说法，或自己读一遍候选段落。':'试试更短的关键词，或从文件中选一段原话。'
   const one=el('div','emptyState',ic('search'),el('h2','',message),el('p','',lead))
   if(t.rows.length)one.append(btn('plain',()=>{t.accepted=true;render()},'仍看候选段落'))
   if(window.HAS_BGE&&!t.noLink&&t.mode==='word')one.append(btn('plain',()=>search(t.q,'meaning',t.filter,t.side,t.origin,true),'试试 AI 语义'))
   if(t.origin||t.filter!=='all')one.append(btn('plain',()=>search(t.q,t.mode),'查全部材料'))
   $('rail').append(one);return
  }
 }else{
  $('tools').append(el('h2','path-title',t.name))
  if(t.kind==='same')$('notice').append(el('p','quiet','按日期排列，同一标识可能包含多个版本。重复引用不会增加独立实验的数量。'))
  if(t.kind==='path')$('notice').append(el('p','quiet','点任一条线索，查看原文与出处。'))
 }
 const heading=t.kind==='path'?'这件事的经过':t.kind==='same'?'引用记录':find?display[t.mode]+'查找':'按原文顺序'
 const tag=find?'每份资料先看一段':t.kind==='path'?'手选':t.rows.length+' 段'
 $('rail').append(el('div','metarow',el('b','',heading),el('small','',tag)))
 const block=el('div','entries')
 $('rail').append(block)
 for(const [i,r] of t.rows.slice(0,t.limit).entries()){
  const y=source(r.id),d=y.d
  const row=btn('entry'+(r.label?' step':''),()=>selected(i))
  const title=y.day.name||fmt(y.day.date)
  const badge=d.page?'第 '+d.page+' 页':'第 '+line(d)+' 行'
  row.append(el('span','rowdate',el('span','',title),el('small','',badge)))
  if(r.label)row.append(el('strong','',r.label))
  row.append(el('span','blurb',r.note||brief(d.body,find?t.q:'')))
  row.dataset.row=i;row.setAttribute('aria-pressed',String(i===t.index))
  block.append(row)
 }
 if(t.rows.length>t.limit)$('rail').append(btn('more',()=>{
  const old=t.limit;t.limit+=5;render()
  $('rail').querySelector('[data-row="'+old+'"]')?.focus({preventScroll:true})
 },'再看几'+(find?'份':'段'),ic('fold')))
 if(t.kind==='path'){
  const p=E.paths[t.n]
  const end=el('aside','takeaway',el('b','','下次怎么用'),el('p','',p.next))
  if(p.link)end.append(anchor(p.link,'link',p.linkText,ic('open')))
  $('rail').append(end)
 }
 article()
}
function contextBox(title){
 const root=el('details','context')
 root.append(el('summary','',title,ic('fold')))
 return root
}
function showSource(d,day){
 const row=el('div','source')
 if(day.pdf)row.append(anchor(day.pdf+(d.page?'#page='+d.page:''),'link',d.page?'PDF 第 '+d.page+' 页':'打开 PDF',ic('open')))
 if(day.md)row.append(anchor(day.md,'link','原文第 '+line(d)+' 行',ic('open')))
 else row.append(el('span','quiet','第 '+line(d)+' 行'))
 if(!day.pdf&&day.date)row.append(el('span','quiet',fmt(day.date,true)))
 return row
}
function article(){
 const t=view,r=current();if(!r)return
 const {k,d,day,title}=source(r.id)
 const main=$('reader')
 main.hidden=false
 main.replaceChildren(btn('mobileBack',()=>{
  $('work').classList.remove('mobileDoc')
  const last=$('rail').querySelector('[aria-pressed=true]')
  last?.scrollIntoView({block:'center'});last?.focus({preventScroll:true})
 },ic('left'),'回到列表'))
 const meta=el('div','articleHead',el('span','dayname',title))
 const add=btn('add',()=>book.toggle(d.id));add.dataset.pin=d.id;meta.append(add);main.append(meta)
 const head=d.title==='正文'?(r.label||'原文摘录'):d.title
 main.append(el('h2','',head))
 const q=t.kind==='search'?t.q:''
 const words=matches(d,q).slice(0,4)
 const label=t.kind==='search'?(words.length?'命中字词　'+words.join('、'):(t.mode==='word'?'含相同单字':'模型返回的近义片段')):t.kind==='same'?'来源标识　'+t.key:''
 if(label)main.append(el('div','basis',label))
 main.append(el('blockquote','quote',highlight(d.body,q)),showSource(d,day))
 const {byDay,data,engine}=bank
 const around=byDay.get(d.day),idx=around.indexOf(k)
 function chooser(values,title){
  const details=contextBox(title)
  for(const other of values){
   const next=data.docs[other]
   const b=btn('excerpt',()=>goDocument(next.id),el('b','','第 '+line(next)+' 行'),squeeze(next.body,165))
   if(other===k){b.disabled=true;b.append('　← 当前段落')}
   details.append(b)
  }
  if(t.kind!=='doc')details.append(btn('link',()=>goDocument(d.id),'按原文顺序浏览',ic('right')))
  return details
 }
 const task=el('div','tasks')
 if(day.date){
  const dates=data.days.filter(x=>x.date).map(x=>x.date)
  if(dates.some(x=>x>day.date))task.append(btn('primary',()=>newSearch(d.body.slice(0,100),'mix','later',d.id),'查后续',ic('right')))
  if(dates.some(x=>x<day.date))task.append(btn('plain',()=>newSearch(d.body.slice(0,100),'mix','earlier',d.id),'找更早的记录'))
 }
 if(bank===mine){
  task.append(btn('primary',()=>{
   remember();bank=shelf;search(d.body.slice(0,100),'mix','all','shelf',d.id,true)
  },'用这段查'+E.name,ic('right')))
 }
 if(task.childElementCount)main.append(task)
 const repeated=d.refs.map(([key,label,u])=>{
  const n=new Set(engine.related(key,k).map(x=>data.docs[x].day)).size
  return {n,key,label,u}
 }).filter(x=>x.n>0)
 if(repeated.length){
  const list=el('div','same',el('h3','','同一来源'))
  for(const {n,key,label,u} of repeated){
   const name=label.length<3||/^\d+$/.test(label)?squeeze(key,46):squeeze(label,48)
   const b=btn('chain',()=>chronology(key,u,d.id),el('span','',name),el('span','','另有 '+n+(bank===mine?' 份':' '+E.unit),ic('right')))
   list.append(b)
  }
  list.append(el('small','','同一链接或论文标识，可能有不同版本。'));main.append(list)
 }
 if(around.length>1)main.append(chooser(around.slice(Math.max(0,idx-1),idx+2),'读前后段落'))
 if(t.kind==='search'){
  const results=t.ranked
  const keys=t.mode==='word'?results.lx:t.mode==='mix'?[...results.sy].sort((a,b)=>results.pvals[b[0]]-results.pvals[a[0]]):results.sy
  const extra=keys.map(x=>x[0]).filter(j=>j!==k&&data.docs[j].day===d.day).slice(0,4)
  if(extra.length)main.append(chooser(extra,'这份资料里还有哪些相近段落'))
 }
 if(d.refs.length){
  const detail=contextBox('原文中的外部链接 · '+d.refs.length)
  for(const [key,label,url] of d.refs){
   const u=safeUrl(url)
   if(!u)continue
   const line=anchor(url,'out',el('span','',label.length>2?label:squeeze(key,76),el('small','',u.hostname)),ic('open'))
   detail.append(line)
  }
  main.append(detail)
 }
 if(t.kind==='path'){
  const path=E.paths[t.n]
  const box=el('aside','guide',el('b','','阅读提示'),el('p','',r.note))
  if(path.link)box.append(anchor(path.link,'link',path.linkText,ic('open')))
  main.append(box)
 }
 const nav=el('div','readerNav')
 function move(i){
  if(t.limit<=i){t.limit=i+1;render()}
  selected(i)
 }
 if(t.index>0)nav.append(btn('back',()=>move(t.index-1),ic('left'),'上一段'))
 if(t.index+1<t.rows.length)nav.append(btn('back next',()=>move(t.index+1),'下一段',ic('right')))
 if(nav.childElementCount)main.append(nav)
 book.mark()
}
function importInit(){
 const i=$('importer'),info=$('importStatus'),area=$('drop'),go=$('importGo')
 let discard=false
 function stage(list){
  discard=false
  files=Array.from(list);go.disabled=!files.length
  const msg=files.length?'已选择 '+files.length+' 份，合计 '+Math.ceil(files.reduce((n,x)=>n+x.size,0)/1000)+' KB。':'支持 Markdown 和纯文本。'
  info.textContent=msg+(mine?' 读入后会替换当前文稿及其临时摘录。':' 原文只在本页保留。')
 }
 $('import').onclick=()=>{
  $('files').value='';$('forget').hidden=!mine;stage([]);i.showModal()
 }
 $('files').onchange=e=>stage(e.target.files)
 for(const x of ['dragover','dragleave','drop'])area.addEventListener(x,e=>{
  e.preventDefault();area.classList.toggle('hover',x==='dragover')
  if(x==='drop')stage(e.dataTransfer.files)
 })
 function ok(){
  if(!book.hasImport()||discard)return true
  discard=true;info.textContent='还有临时摘录。可以先关闭这里，去摘录本导出。要直接移除这些摘录，请再点一次。';return false
 }
 $('forget').onclick=()=>{
  if(!ok())return
  stop();book.forget();mine=null;bank=shelf;stage([]);$('files').value='';i.close();home()
 }
 go.onclick=async()=>{
  if(!files.length||!ok())return
  go.disabled=true
  try{
   const data=await fromFiles(files)
   if(!i.open)return
   const next=pool(data,null)
   stop();book.forget();mine=next;bank=next;stage([]);$('files').value='';i.close();home()
   toast('已读入 '+data.days.length+' 份文稿，共 '+data.docs.length+' 段。')
  }catch(err){
   info.textContent=err instanceof TypeError?'未能按 UTF-8 读入。请用 UTF-8 保存文本。':err.message
   go.disabled=false
  }
 }
 i.addEventListener('close',()=>{files=[];$('files').value=''})
}
function init(){
 if(!window.HAS_BGE){
  $('modes').hidden=true
  hint.word='输入关键词或文章链接。搜索和摘录都在本地完成。'
 }else $('modelStatus').textContent='已安装 BGE 中文模型。AI 语义按意思查找，综合模式同时参考字词。'
 $('finder').onsubmit=e=>{e.preventDefault();taskInput()}
 $('query').oninput=()=>{$('clear').hidden=!$('query').value;if(!pending)$('hint').textContent=hint[model]}
 $('clear').onclick=()=>{if(pending)home();else setQuery('');$('query').focus()}
 $('start').onclick=()=>{bank=shelf;home()}
 for(const x of $('modes').children)x.onclick=()=>{
  const s=x.dataset.mode
  changeMode(s)
  const q=$('query').value.trim()
  if(q&&view?.kind==='search'&&q===view.q)search(q,s,view.filter,view.side,view.origin,true)
  else if(q&&view)search(q,s)
  else $('query').focus()
 }
 document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return
  if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)){e.preventDefault();$('query').focus()}
  if(e.key==='Escape'&&e.target.tagName!=='INPUT'&&view)back()
 })
 for(const x of document.querySelectorAll('[data-close]'))x.onclick=()=>x.closest('dialog').close()
 $('about').onclick=()=>$('info').showModal()
 if(E.help)$('links').prepend(anchor(E.help,'',E.label))
 if(E.home)$('links').prepend(anchor(E.home,'','回到资料库',ic('open')))
 importInit();home()
 const hash=location.hash.slice(1)
 if(hash.startsWith('doc='))goDocument(hash.slice(4))
 if(/^trail=\d+$/.test(hash))pathPage(Number(hash.slice(6)))
}
init()
})()
