/* Paragraph retrieval. Document titles, human guide texts and the answer dates are not features. */
;(function(root){
'use strict'
const normal=s=>String(s).normalize('NFKC').toLowerCase()
const weak=new Set([...'的了他她它和或在是都把为与从上这有个还会用能时而对就做没有一我到也好中要多不与可更哪些什么怎么一下为什么吗呢吗让', '如何','可以','我们','一个','什么','哪些','这个','还是','真的','能否','能不','的时','为什','是否','一下','怎么','怎样','没有','不会','需要','如果','时候','意思','之后','有没','已经','有哪'])
const prefix='为这个句子生成表示以用于检索相关文章：'
function tokens(s){
 const x=normal(s).match(/[a-z]+[a-z0-9]*(?:[-+.][a-z0-9]+)*|\d+(?:\.\d+)*|[\p{Script=Han}]+/gu)||[]
 const out=[]
 for(const word of x){
   if(/^\p{Script=Han}/u.test(word)){
     const c=Array.from(word)
     for(let i=0;i<c.length;i++){
       if(!weak.has(c[i]))out.push(c[i])
       if(i&& !weak.has(c[i-1]+c[i]))out.push(c[i-1]+c[i])
     }
   }else if(word.length>1||/\d/.test(word))out.push(word)
 }
 return out
}
function unpack(s,count){
 const raw=atob(s)
 if(raw.length!==count*1024)throw Error('索引大小不符')
 const codes=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)codes[i]=raw.charCodeAt(i)
 return new Int16Array(codes.buffer)
}
function compare(a,b){return b[1]-a[1]||a[0]-b[0]}
function rowsOrder(arr,allow){
 const a=[]
 for(let i=0;i<arr.length;i++)if(allow(i))a.push([i,arr[i]])
 return a.sort(compare)
}
function rankUnits(rows,docs){
 const used=new Set(),out=[]
 for(const [id,val] of rows){
   const day=docs[id].day
   if(used.has(day))continue
   used.add(day)
   out.push({id,day,val})
 }
 return out
}
class Index{
 constructor(book,encoded){
  this.docs=book.docs;this.days=book.days;this.source=book.origin||[]
  this.vec=encoded?unpack(encoded,this.source.length):null
  this.len=[];this.post=new Map();this.refs=new Map();this.byId=new Map()
  for(const [i,d] of this.docs.entries()){
   this.byId.set(d.id,i)
   const t=tokens((d.title==='正文'?'':d.title.slice(0,26))+' '+d.body)
   this.len.push(t.length)
   const freq=new Map()
   for(const x of t)freq.set(x,(freq.get(x)||0)+1)
   for(const [x,count] of freq){
    if(!this.post.has(x))this.post.set(x,[])
    this.post.get(x).push([i,count])
   }
   for(const [id] of d.refs){
    if(!this.refs.has(id))this.refs.set(id,[])
    this.refs.get(id).push(i)
   }
  }
  this.avg=this.len.reduce((x,y)=>x+y,0)/Math.max(1,this.len.length)||1
 }
 lexical(q,allow){
  const a=new Float64Array(this.docs.length)
  let nDocs=a.length,avg=this.avg
  if(allow){
   let total=0;nDocs=0
   for(let i=0;i<a.length;i++)if(allow(i)){total+=this.len[i];nDocs++}
   avg=total/Math.max(1,nDocs)||1
  }
  for(const term of new Set(tokens(q))){
   const all=this.post.get(term)
   if(!all)continue
   const posting=allow?all.filter(t=>allow(t[0])):all
   const idf=Math.log(1+(nDocs-posting.length+.5)/(posting.length+.5))
   const w=/^\p{Script=Han}$/u.test(term) ? .28 : 1
   for(const [i,n] of posting)a[i]+=w*idf*n*2.5/(n+1.5*(.25+.75*this.len[i]/avg))
  }
  return a
 }
 semantic(v){
   if(!v||!this.vec)return null
   if(v.length!==512)throw Error('编码器与资料库不匹配')
   const score=new Float64Array(this.docs.length).fill(-1)
   const x=this.vec
   for(let m=0;m<this.source.length;m++){
     const end=m*512
     let w=0,ss=0
     for(let i=0;i<512;i++){const t=x[end+i];w+=v[i]*t;ss+=t*t}
     const k=this.source[m],s=w/Math.sqrt(Math.max(1,ss))
     if(s>score[k])score[k]=s
   }
   return score
 }
 query(q,v,allow){
  const lex=this.lexical(q,allow),sem=this.semantic(v)
  allow=allow||(()=>true)
  const lx=rowsOrder(lex,i=>allow(i)&&lex[i]>0)
  const sy=sem?rowsOrder(sem,allow):[]
  const word=rankUnits(lx,this.docs),meaning=rankUnits(sy,this.docs)
  const merged=new Map()
  for(const list of [word,meaning]){
   for(const [i,r] of list.entries()){
     if(!merged.has(r.day))merged.set(r.day,{day:r.day,id:r.id,val:0,rank:i})
     const t=merged.get(r.day);t.val+=1/(11+i)
     if(i<t.rank){t.id=r.id;t.rank=i}
   }
  }
  const mix=[...merged.values()].sort((a,b)=>b.val-a.val||a.rank-b.rank||a.id-b.id)
  const pvals=new Float64Array(this.docs.length)
  for(const list of [lx,sy])for(let i=0;i<list.length;i++)pvals[list[i][0]]+=1/(11+i)
  return {word,meaning,mix,lex,sem,lx,sy,pvals}
 }
 related(key,i){
   const d=this.docs[i]
   return (this.refs.get(key)||[]).filter(k=>this.docs[k].day!==d.day)
 }
}
root.LaterRank={tokens,Index,normal,prefix}
})(typeof globalThis!=='undefined'?globalThis:this)
