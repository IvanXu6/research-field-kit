'use strict'
const $=s=>document.getElementById(s),E=EDITION
function el(tag,cls='',...kids){
 const e=document.createElement(tag)
 if(cls)e.className=cls
 e.append(...kids.filter(x=>x!=null))
 return e
}
function ic(id){
 const ns='http://www.w3.org/2000/svg',a=document.createElementNS(ns,'svg'),u=document.createElementNS(ns,'use')
 a.setAttribute('aria-hidden','true');u.setAttribute('href','#'+id);a.append(u);return a
}
function btn(cls,fn,...children){
 const b=el('button',cls,...children);b.type='button';b.addEventListener('click',fn);return b
}
function anchor(url,cls,...children){
 const a=el('a',cls,...children)
 a.href=url;a.target='_blank';a.rel='noreferrer noopener';return a
}
function safeUrl(s){
 if(!/^https?:\/\/[^\s\\<>"\x00-\x1f]{1,850}$/iu.test(s))return null
 try{const u=new URL(s);return (!u.username&&!u.password)?u:null}catch{return null}
}
function reference(s){
 let v=String(s).normalize('NFKC').trim()
 if(/^10\.\d{4,9}\/[^\s]+$/i.test(v))v='https://doi.org/'+v
 if(/^(arxiv:\s*)?\d{4}\.\d{4,5}(v\d+)?$/i.test(v))v='https://arxiv.org/abs/'+v.replace(/^arxiv:\s*/i,'')
 const u=safeUrl(v)
 if(!u)return null
 const host=u.hostname.toLowerCase().replace(/^www\./,''),get=k=>u.searchParams.get(k)||''
 let p
 try{p=decodeURIComponent(u.pathname).replace(/\/+$/,'')}catch{return null}
 let m
 if(/(^|\.)arxiv\.org$/.test(host)&&(m=p.match(/^\/(?:abs|pdf|html)\/(\d{4}\.\d+)/)))return 'arxiv:'+m[1]
 if(host==='zenodo.org'&&(m=p.match(/^\/records?\/(\d+)$/)))return 'zenodo:'+m[1]
 if(['doi.org','dx.doi.org'].includes(host)&&p.startsWith('/10.'))return p.toLowerCase().startsWith('/10.5281/zenodo.')?'zenodo:'+p.split('.').at(-1):'doi:'+p.slice(1).toLowerCase()
 if(host==='aclanthology.org'&&/^\/(?:\d{4}|[A-Z]\d\d-)/.test(p))return 'acl:'+p.slice(1).replace(/\.pdf$/,'')
 if(host==='openreview.net'&&get('id'))return 'openreview:'+get('id')
 if(host==='journals.plos.org'&&/\/article(\/file)?$/.test(p)&&get('id').startsWith('10.1371/'))return 'doi:'+get('id').toLowerCase()
 if(/\/(?:articles?|papers?|article-abstract|doi\/[\w-]+)\/.+/.test(p)||host==='pubmed.ncbi.nlm.nih.gov'&&p)return 'paper:'+host+p.replace(/\.pdf$/,'')+(get('id')?'?id='+get('id'):'')
 return p.length>2?'link:'+host+p+u.search:null
}
function refsFrom(s){
 const out=new Map()
 for(const m of s.matchAll(/https?:\/\/[^\s\]），。、】><"]+/g)){
  const href=m[0].replace(/[.;，：;）)\]]+$/,'')
  const key=reference(href)
  if(key)out.set(key,[key,new URL(href).hostname,href])
 }
 return [...out.values()]
}
const squeeze=(s,max)=>s.length<=max?s:s.slice(0,Math.max(1,max-1))+'…'
const line=d=>d.id.split('@').at(-1)
async function sha(s){
 const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
 return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')
}
async function portablePin({day,d,place}){
 const file=day.name||day.md.split('/').at(-1)
 const group=place.byDay.get(d.day).map(i=>place.data.docs[i])
 const i=group.indexOf(d), heading=d.anchorTitle??d.title
 if(!day.digest||i<0||file.startsWith('.')||file.startsWith('~')||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069/:\\<>"|?*]/.test(file))
  throw Error('请使用普通的文稿文件名，去掉特殊符号。')
 if([...d.body].length>8192)throw Error('这段话超过 8192 字，分行后再试。')
 const ctx=[heading,group[i-1]?.body||'',group[i+1]?.body||''].join('\n')
 return {schema:'passage-trail/v1',file,line:Number(line(d)),quote:d.body,file_sha256:day.digest,context_sha256:await sha(ctx)}
}
let toastTimer
function toast(message){
 $('toast').textContent=message;clearTimeout(toastTimer)
 toastTimer=setTimeout(()=>{$('toast').textContent=''},3500)
}
function notebook(get,openDoc,suggest){
 const key='later.paper.v2.'+E.key,stored=['topic','choice','why','trigger']
 let durable=true,ids=[]
 try{
  const s=JSON.parse(localStorage.getItem(key)||'{}')
  if(s&&typeof s==='object'){
   if(Array.isArray(s.pins))ids=[...new Set(s.pins.filter(x=>typeof x==='string'&&get(x)?.d))]
   for(const k of stored)if(typeof s[k]==='string')$(k).value=s[k]
  }
 }catch{durable=false}
 function render(){
  const count=ids.length
  $('savePins').disabled=!count
  $('badge').textContent=count
  $('pins').replaceChildren(el('h3','',count?'保留的段落 · '+count:'还没有摘录'))
  if(!count)$('pins').append(el('p','quiet','打开一个段落，点「摘录」。你可以把不同日期的材料放在一起。'))
  for(const id of ids){
   const item=get(id);if(!item)continue
   const {d,title}=item
   const jump=btn('saved',()=>{$('notes').close();openDoc(id)},el('span','',title+' · 第 '+line(d)+' 行'),squeeze(d.body,88))
   const remove=btn('cross',()=>toggle(id),ic('x'));remove.setAttribute('aria-label','移除摘录 '+title)
   $('pins').append(el('div','one-pin',jump,remove))
  }
  status()
 }
 function status(){
  $('memory').textContent=durable?'笔记和内置资料的摘录保存在本机浏览器。导入文稿的摘录只保留到本页关闭。':'浏览器未提供本地存储。关闭前请导出。'
 }
 function persist(){
  const obj={pins:ids.filter(i=>!i.startsWith('imp-'))}
  for(const k of stored)obj[k]=$(k).value
  try{localStorage.setItem(key,JSON.stringify(obj));durable=true}catch{durable=false}
  status()
 }
 function mark(){
  document.querySelectorAll('[data-pin]').forEach(b=>{
   const ok=ids.includes(b.dataset.pin);b.setAttribute('aria-pressed',String(ok))
   b.replaceChildren(ic(ok?'tick':'mark'),ok?'已摘录':'摘录')
  })
 }
 function toggle(id){
  if(!get(id))return
  if(ids.includes(id))ids=ids.filter(t=>t!==id)
  else{
   ids.push(id)
   if(!$('topic').value.trim()&&!id.startsWith('imp-'))$('topic').value=squeeze(suggest(),360)
  }
  persist();render();mark()
 }
 function text(){
  const safe=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\\/g,'\\\\').replace(/([\x60*#_~\[\]!|])/g,'\\$1').replace(/\n/g,'\n\n')
  const out=['# '+safe($('topic').value.trim()||'我的摘录'),'', '## 我的判断','',$('choice').value,'',safe($('why').value.trim()||'尚未记录'),'','## 什么时候再看','',safe($('trigger').value.trim()||'尚未记录'),'','## 依据','']
  for(const id of ids){
   const x=get(id);if(!x)continue
   const {d,title,day}=x
   out.push('### '+safe(title)+' · 第 '+line(d)+' 行'+(d.page?' · PDF 第 '+d.page+' 页':''),'',safe(d.title),'','> '+safe(d.body),'')
   if(day.pdf)out.push('原件　'+safe(day.pdf.split('/').at(-1)),'')
   for(const [,label,url] of d.refs)if(safeUrl(url))out.push('- ['+safe(label)+'](<'+url+'>)')
   out.push('')
  }
  return out.join('\n')
 }
 for(const k of stored)$(k).addEventListener('input',persist)
 $('mine').onclick=()=>{render();$('confirm').hidden=true;$('notes').showModal()}
 $('savePins').onclick=async()=>{
  const button=$('savePins')
  try{
   button.disabled=true
   if(!crypto.subtle)throw Error('需要支持本地文件摘要的浏览器。请用新版 Edge 或 Chrome 打开。')
   if(ids.length>50)throw Error('每次最多 50 段，请分批复核。')
   const notes=await Promise.all(ids.map(id=>portablePin(get(id))))
   const blob=new Blob([JSON.stringify(notes,null,2)],{type:'application/json'})
   if(blob.size>2000000)throw Error('摘录太长，请分批导出。')
   const a=el('a');a.download='后来呢-复核.json';a.href=URL.createObjectURL(blob)
   document.body.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(a.href),15000)
   $('memory').textContent='已导出 '+notes.length+' 条原文。下次把 JSON 交给 passage-trail verify。'
  }catch(e){$('memory').textContent=e.message}
  finally{button.disabled=!ids.length}
 }
 $('export').onclick=()=>{
  const u=URL.createObjectURL(new Blob([text()],{type:'text/markdown;charset=utf-8'}))
  const a=el('a');a.download='后来呢-摘录.md';a.href=u;document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(u),15000)
  $('memory').textContent='已交给浏览器下载。分享前请检查摘录和个人笔记。'
 }
 $('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(text());$('memory').textContent='已复制为 Markdown。'}catch{$('memory').textContent='浏览器未允许复制。可以用右侧按钮直接导出。'}
 }
 $('reset').onclick=()=>{$('confirm').hidden=false;$('cancelReset').focus()}
 $('cancelReset').onclick=()=>{$('confirm').hidden=true;$('reset').focus()}
 $('doReset').onclick=()=>{
  ids=[];for(const k of stored)$(k).value=''
  $('choice').selectedIndex=0
  try{localStorage.removeItem(key)}catch{durable=false}
  render();mark();$('confirm').hidden=true
 }
 render()
 return {mark,toggle,hasImport:()=>ids.some(i=>i.startsWith('imp-')),forget(){ids=ids.filter(i=>!i.startsWith('imp-'));render();mark()}}
}
function fromFiles(files){
 if(new Set(files.map(f=>f.name)).size!==files.length)throw Error('有两份同名文稿。请改名后再一起导入。')
 const total=files.reduce((a,f)=>a+f.size,0)
 if(!files.length||files.length>20||total>1e6||files.some(f=>!/\.(md|txt|markdown)$/i.test(f.name)))throw Error('请选择最多 20 份 .txt 或 .md 文稿，合计不超过 1 MB。')
 return read()
 async function read(){
  const days=[],docs=[],segments=[],origin=[]
  let j=0
  for(const f of files){
   const s=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()).normalize('NFC')
   if(s.includes('\u0000'))throw Error('请先把文件另存为 UTF-8 文本。')
   const id='imp-'+(++j)
   const m=f.name.match(/(20\d\d)[-.年](\d{1,2})[-.月](\d{1,2})/)
   let date=m?[m[1],m[2].padStart(2,'0'),m[3].padStart(2,'0')].join('-'):null
   if(date&&(!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))date=null
   const name=f.name.replace(/[\u202a-\u202e\u2066-\u2069]/g,'')
   const n=docs.length
   let h='正文',anchorTitle=''
   for(const [i,raw] of s.split(/\r\n|[\r\n]/).entries()){
    const body=raw.trim()
    if(!body)continue
    if(/^#{1,6}\s+\S/.test(body)){h=anchorTitle=Array.from(body.replace(/^#+\s+/,'')).slice(0,120).join('');continue}
    if(body.length>100000||docs.length>=12000)throw Error('有单行超过十万字符，或正文超过一万两千行。请分开读入。')
    docs.push({day:id,id:id+'@'+(i+1),title:h,anchorTitle,body,refs:refsFrom(body),page:null})
    const chars=Array.from(body)
    for(let p=0;p<chars.length;p+=94){
     segments.push((h==='正文'?'':h.slice(0,26)+'。')+chars.slice(p,p+94).join(''))
     origin.push(docs.length-1)
    }
   }
   if(docs.length>n)days.push({id,date,name,digest:crypto.subtle?await sha(s.replace(/\r\n?/g,'\n')):null})
  }
  if(!days.length)throw Error('这些文件里没有正文。请加入几行文字，再试一次。')
  return {days,docs,origin,segments}
 }
}
async function encodeFiles(data,progress,alive){
 if(data.segments.length>1600)throw Error('这批文稿超过 1,600 个片段，可以分批使用 AI。')
 const a=new Int16Array(data.origin.length*512)
 for(let j=0;j<data.origin.length;j+=8){
  const vs=await LocalBGE.embed(data.segments.slice(j,j+8))
  if(!alive())return null
  for(const [k,v] of vs.entries())for(let p=0;p<512;p++)a[(j+k)*512+p]=Math.round(v[p]*32767)
  progress(j+vs.length,data.origin.length)
 }
 return a
}
