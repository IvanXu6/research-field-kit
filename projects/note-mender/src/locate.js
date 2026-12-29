/* Figure positions in two local Markdown documents. UTF-16 offsets point into
   the untouched input string. Text extraction only. Never render raw input. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('markdown-it'));
  else if (typeof root.markdownit==='function') root.Figure=factory(root.markdownit);
})(globalThis,function(markdownit){
'use strict';
const md=markdownit('commonmark',{html:true,linkify:false,typographer:false,maxNesting:40}).enable('table');
const imageSuffix=/\.(?:avif|png|jpe?g|gif|webp|bmp|svg)$/i;
const norm=t=>String(t??'').replace(/\s+/gu,' ').trim();
const literal=b=>norm(b?.raw);
const cp=s=>Array.from(s);
const squash=s=>norm(s).normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
function plain(raw){
  return norm(raw.replace(/^\s*\[![^\]]+\][+-]?[^\n]*\n/g,'')
    .replace(/<\/?[a-z][^>\n]{0,160}>/ig,'')
    .replace(/\[\[([^\]\n|]+)\|([^\]\n]+)\]\]/g,'$2')
    .replace(/\[([^\]\n]*)\]\([^)\n]*\)/g,'$1')
    .replace(/[\x60*_~]/g,'').replace(/&nbsp;/ig,' '));
}
function cleanPath(p,decode=true){
  if(!p)return '';
  try{if(decode)p=decodeURIComponent(p);}catch{return '';}
  p=p.trim().replace(/\\/g,'/').normalize('NFC');
  if(!p||!imageSuffix.test(p)||/^[\/~]|[\u0000-\u001f\u007f:?*#"<>|\[\]]|%[0-9a-fA-F]{2}/.test(p))return '';
  const parts=[];
  for(const part of p.split('/')){
    if(!part||part==='.')continue;
    if(part==='..'&&parts.length&&parts.at(-1)!=='..')parts.pop();else parts.push(part);
  }
  return parts.join('/');
}
const base=p=>p.split('/').at(-1);
const pathToken=p=>p.split('/').map(q=>encodeURIComponent(q).replace(/[()'!]/g,c=>'%'+c.charCodeAt(0).toString(16))).join('/');
function recognize(line){
  const raw=line.trim();
  if(raw.length>3000)return null;
  const wiki=raw.match(/^!\[\[([^\]\n|]+)(\|[^\]\n]*)?\]\]$/);
  if(wiki){
    const path=cleanPath(wiki[1],false);
    if(!path)return null;
    return {syntax:'wiki',raw,path,alt:'',head:'![[',tail:(wiki[2]||'')+']]'};
  }
  const direct=raw.match(/^(!\[(?:[^\]\\\n]|\\.)*\]\([ \t]*)(.+)\)$/);
  if(!direct)return null;
  const kids=md.parseInline(raw,{})[0]?.children||[];
  if(kids.length!==1||kids[0].type!=='image')return null;
  const path=cleanPath(kids[0].attrGet('src'));
  if(!path)return null;
  const pt=direct[2], len=pt.startsWith('<')?pt.indexOf('>')+1:(pt.search(/[ \t]/)<0?pt.length:pt.search(/[ \t]/));
  if(len<=0)return null;
  return {syntax:'md',raw,path,alt:kids[0].content||'',head:direct[1],tail:pt.slice(len)+')'};
}
function rewrite(ref,p){
  const path=cleanPath(p,false);
  if(!path)throw Error('请填本地图片的相对路径，例如 图/港口.png');
  if(path===ref.path)return ref.raw;
  const raw=ref.head+(ref.syntax==='wiki'?path:pathToken(path))+ref.tail;
  if(recognize(raw)?.path!==path)throw Error('这个文件名不能写成有效的图片链接，请换一个简单的名字。');
  return raw;
}
function splitRows(raw){
  const rows=[];let i=raw.charCodeAt(0)===0xfeff?1:0;
  const re=/\r\n|\r|\n/g; let m;re.lastIndex=i;
  while((m=re.exec(raw))) {rows.push({start:i,end:m.index,raw:raw.slice(i,m.index),eol:m[0]});i=re.lastIndex;}
  if(i<raw.length||!rows.length)rows.push({start:i,end:raw.length,raw:raw.slice(i),eol:''});
  return rows;
}
const special=/^(?:\s*(?:!!!|===|\$\$|\||:\s|\{\{|<p\b)| {4}|\t)/i;
function captureNonStandalone(t,row,record){
  function readHtml(source){
    const found=source.matchAll(/<img\b[^>\n]*?\bsrc\s*=\s*["']([^"']+)["']/ig);
    for(const m of found)record(cleanPath(m[1]),row,'');
  }
  if(t.type==='html_block')readHtml(t.content);
  for(const a of t.children||[]){
    if(a.type==='image')record(cleanPath(a.attrGet('src')),row,a.content||'');
    if(a.type==='html_inline')readHtml(a.content);
    if(a.type==='text')for(const m of a.content.matchAll(/!\[\[([^\]\n|]+)(?:\|[^\]\n]*)?\]\]/g))record(cleanPath(m[1],false),row,'');
  }
}
function parse(raw){
  if(typeof raw!=='string'||!raw.trim())throw Error('文稿里还没有文字。');
  if(raw.includes('\x00'))throw Error('文件含有空字符，请另存为 UTF-8 编码的 Markdown。');
  if(raw.length>1300000)throw Error('文稿超过 130 万字符。请先分出需要修复的章节。');
  const rows=splitRows(raw),eol=rows.find(r=>r.eol)?.eol||'\n';
  if(rows.length>35000||rows.some(l=>l.raw.length>18000))throw Error('文稿太长。请分成章节，并移除很长的内嵌数据。');
  let skip=0;
  if(rows[0].raw.trim()==='---'){
    const end=rows.findIndex((r,i)=>i>0&&/^(---|\.\.\.)[ \t]*$/.test(r.raw));
    if(end>0)skip=end+1;
  }
  const blocks=[],refs=[],seen=[],sections=[],headings=[];
  const tokens=md.parse(rows.map((r,i)=>i<skip?'':r.raw).join('\n'),{});
  let quotes=0, rest=0, section=0;
  const remember=(path,line,alt)=>{if(path)seen.push({path,line,alt});};
  const common=(kind,start,end,rawText,quote='')=>{
    const b={kind,idx:blocks.length,start,end,line:start+1,last:end+1,from:rows[start].start,to:rows[end].end,
      section,title:headings.filter(Boolean).at(-1)||'',trail:headings.filter(Boolean).join(' › '),quote,raw:rawText,text:plain(rawText)};
    blocks.push(b);return b;
  };
  function bar(start,end=start){if(start<rows.length&&end<rows.length)common('bar',start,end,'');}
  for(let j=0;j<tokens.length;j++){
    const t=tokens[j], [lo,hi]=t.map||[-1,-1];
    if(t.type==='blockquote_open'){if(!rest)bar(lo);quotes++;continue;}
    if(t.type==='blockquote_close'){quotes--;if(!rest)bar(blocks.at(-1)?.end??0);continue;}
    if(t.type==='inline'){captureNonStandalone(t,lo+1,remember);continue;}
    if(t.type==='html_block')captureNonStandalone(t,lo+1,remember);
    if(t.nesting===-1){if(rest)rest--;continue;}
    if(rest){if(t.nesting===1)rest++;continue;}
    if(lo<0)continue;
    if(t.type==='heading_open'&&!quotes){
      headings.length=Number(t.tag.slice(1))-1;headings.push(plain(tokens[j+1].content));
      sections.push({line:lo+1,title:headings.at(-1),trail:headings.filter(Boolean).join(' › ')});
      section=sections.length;bar(lo,hi-1);j+=2;continue;
    }
    if(t.type!=='paragraph_open'||quotes>1){
      bar(lo,hi-1);if(t.nesting===1)rest++;continue;
    }
    const sub=rows.slice(lo,hi).map(r=>quotes?r.raw.replace(/^ {0,3}>[ \t]?/,''):r.raw);
    const prefix=quotes?'> ':'';
    if((quotes&&rows.slice(lo,hi).some(r=>!/^ {0,3}>/.test(r.raw)))||
        sub.some(line=>special.test(line))||/\x60[^\x60]*\n[^\x60]*\x60/.test(sub.join('\n'))){
      bar(lo,hi-1);continue;
    }
    let first=0;
    function addText(to){
      if(to<=first)return;
      const s=sub.slice(first,to).join('\n');
      const kind=/(?:!\[|<img\b)/i.test(s)||!plain(s)?'bar':'body';
      common(kind,lo+first,lo+to-1,s,prefix);
    }
    for(let i=0;i<sub.length;i++){
      const f=recognize(sub[i]);if(!f)continue;
      addText(i);
      const b=common('image',lo+i,lo+i,f.raw,prefix);
      Object.assign(b,f);
      b.loc=rows[b.start].start+rows[b.start].raw.indexOf(f.raw);
      refs.push(b);first=i+1;
    }
    addText(sub.length);
  }
  // Some parsers split wiki syntax into several text tokens. Keep all source-line occurrences.
  const counts=new Map();
  for(const s of seen)counts.set(s.path,(counts.get(s.path)||0)+1);
  const totals=new Map();
  for(const f of refs){
    const n=(totals.get(f.path)||0)+1;totals.set(f.path,n);
    if((counts.get(f.path)||0)<n){seen.push({path:f.path,line:f.line,alt:f.alt});counts.set(f.path,n);}
    f.left=blocks[f.idx-1]?.kind==='body'?blocks[f.idx-1]:null;
    f.right=blocks[f.idx+1]?.kind==='body'?blocks[f.idx+1]:null;
  }
  const gaps=[],manual=[];
  function make(left,right,mode,pos,host){
    const origin=host||right||left, quote=origin.quote;
    const gap={key:mode+'@'+pos,mode,pos,left,right,quote,section:origin.section,trail:origin.trail,title:origin.title,
      line:right?.line||left?.last,fromLine:left?.last||0,toLine:right?.line||0};
    if(left&&right)gaps.push(gap);manual.push(gap);
  }
  for(const b of blocks){
    if(b.kind!=='body')continue;
    const prev=blocks[b.idx-1],next=blocks[b.idx+1];
    if(!prev||prev.kind!=='body'){
      if(prev?.kind!=='image')make(null,b,'before',b.from);
    }else if(prev.quote===b.quote&&prev.section===b.section){
      const blank=rows.slice(prev.end+1,b.start);
      if(blank.every(r=>/^\s*>?\s*$/.test(r.raw)))make(prev,b,'block',b.from);
    }
    if(b.start!==b.end&&b.end-b.start<=55&&!/[<>\[\]\x60~*_\\$|]/.test(b.raw)){
      // A deleted image between two contiguous lines leaves no blank line.
      const parts=b.raw.split('\n');
      for(let k=1;k<parts.length;k++){
        const row=b.start+k,lhs=parts.slice(0,k).join('\n'),rhs=parts.slice(k).join('\n');
        if(!squash(lhs)||!squash(rhs))continue;
        make({...b,last:row,end:row-1,raw:lhs,text:plain(lhs)},{...b,line:row+1,start:row,raw:rhs,text:plain(rhs)},'lines',rows[row].start,b);
      }
    }
    // A merged paragraph may need an image between sentences. Limit splitting to plain single lines.
    if(b.start===b.end&&b.raw.length<=1600&&!/[<>\[\]\x60~*_\\$|]/.test(b.raw)){
      const shift=b.from+rows[b.start].raw.indexOf(b.raw);
      for(const m of b.raw.matchAll(/[。！？!?]+[”’」』）)]*|[.](?=\s+[A-Z])/g)){
        const pos=m.index+m[0].length, lhs=b.raw.slice(0,pos), rhs=b.raw.slice(pos);
        if(squash(lhs).length<4||squash(rhs).length<4)continue;
        if(/^(?:\s{4}|\t| {0,3}(?:[>#]|[-+*]\s|\d+[.)]\s|!\[))/.test(rhs))continue;
        make({...b,raw:lhs,text:plain(lhs)},{...b,raw:rhs,text:plain(rhs)},'sentence',shift+pos,b);
      }
    }
    if(!next||next.kind==='bar')make(b,null,'after',b.to);
    if(manual.length>3800)throw Error('可选位置太多，请一次打开一章。');
  }
  return {raw,rows,eol,sections,blocks,refs,seen,counts,gaps,manual};
}

function documentIdf(doc){
  const vecs=new Map(), weights=new Map(), vocab=new Map();
  const bodies=doc.blocks.filter(b=>b.kind==='body').map(b=>squash(b.text).slice(0,750));
  const N=bodies.length;
  function grams(t){
    const m=new Map();
    const terms=cp(t);
    for(let size=1;size<=3;size++){
      for(let j=0;j+size<=terms.length;j++){
        const key=terms.slice(j,j+size).join('');
        m.set(key,(m.get(key)||0)+1);
      }
    }
    return m;
  }
  for(const t of bodies)for(const k of grams(t).keys())vocab.set(k,1+(vocab.get(k)||0));
  function vector(t){
    if(vecs.has(t))return vecs.get(t);
    const m=grams(t);let n=0;
    for(const [k,tf] of m){
      if(!weights.has(k))weights.set(k,(1+Math.log((1+N)/(1+(vocab.get(k)||0))))*([0,.54,1,.82][cp(k).length]));
      const x=(1+Math.log(tf))*weights.get(k);m.set(k,x);n+=x*x;
    }
    for(const [k,v] of m)m.set(k,v/(Math.sqrt(n)||1));
    if(vecs.size<3200)vecs.set(t,m);
    return m;
  }
  return (a,b)=>{
    if(!a||!b)return 0;if(a===b)return 1;
    let x=vector(a),y=vector(b),sum=0;
    if(x.size>y.size)[x,y]=[y,x];
    for(const [k,v] of x)sum+=v*(y.get(k)||0);
    return Math.min(1,sum);
  };
}
function similarity(a,b){
  if(!a||!b)return 0;if(a===b)return 1;
  const n=a.length,m=b.length;
  const d=Uint16Array.from({length:m+1},(_,j)=>j),seq=new Uint16Array(m+1);
  for(let i=1;i<=n;i++){
    let p=d[0],u=0;d[0]=i;
    for(let j=1;j<=m;j++){
      const x=d[j],y=seq[j],same=a.charCodeAt(i-1)===b.charCodeAt(j-1);
      d[j]=same?p:Math.min(p+1,d[j-1]+1,x+1);
      seq[j]=same?u+1:Math.max(seq[j-1],y);p=x;u=y;
    }
  }
  return .67*(1-d[m]/Math.max(n,m))+.33*(2*seq[m]/(n+m));
}
function edge(b,side){
  const a=cp(b?.text||'');return (side==='l'?a.slice(-126):a.slice(0,126)).join('');
}
function inner(a,b){
  if(!a||!b||a.length!==b.length)throw Error('句向量缺失');
  let d=0;for(let i=0;i<a.length;i++)d+=a[i]*b[i];
  if(!Number.isFinite(d))throw Error('句向量无效');return Math.max(-1,Math.min(1,d));
}
const bound=n=>Math.min(1,Math.max(0,n));
const duplicate=(a,b)=>literal(a.left)===literal(b.left)&&literal(a.right)===literal(b.right);
function check(old,now,target){
  const hits=now.seen.filter(f=>f.path===target.path);
  const homonym=now.seen.filter(f=>f.path!==target.path&&base(f.path).toLowerCase()===base(target.path).toLowerCase());
  const sameCaption=target.alt&&squash(target.alt).length>=3?
    now.seen.filter(f=>f.path!==target.path&&squash(f.alt)===squash(target.alt)):[];
  const oldCount=old.counts.get(target.path)||1;
  const existing=now.refs.find(f=>f.path===target.path);
  // Several local figures under one heading replaced together may be a new edition.
  const ancestry=target.trail.split(' › ').filter(Boolean);
  let sameSection=[],wholesale=null;
  for(let depth=ancestry.length;depth>=(ancestry.length===1?1:2);depth--){
    const prefix=ancestry.slice(0,depth).join(' › ');
    const under=f=>f.trail===prefix||f.trail.startsWith(prefix+' › ');
    const oldSet=old.refs.filter(under);sameSection=now.refs.filter(under);
    if(oldSet.length>=3&&sameSection.length>=2&&!oldSet.some(o=>sameSection.some(n=>n.path===o.path))){
      wholesale={title:ancestry[depth-1],before:oldSet.length,after:sameSection.length};break;
    }
  }
  const between=now.refs.filter(f=>f.path!==target.path&&target.left&&target.right&&f.left&&f.right&&duplicate(f,target));
  let stop='',suspects=[];
  if(hits.length>=oldCount){stop='present';suspects=hits;}
  else if(oldCount>1){stop='repeatedImage';suspects=hits;}
  else if(wholesale){stop='rewrite';suspects=sameSection;}
  else if(homonym.length||sameCaption.length||between.length){
    stop='possiblyPresent';suspects=[...new Map([...between,...homonym,...sameCaption].map(r=>[r.path+'|'+r.line,r])).values()];
  }
  else if(!target.left||!target.right)stop='oneSide';
  else if(!now.gaps.length)stop='noGap';
  return {stop,existing,hits,suspects,oldCount,wholesale};
}
function prepare(old,now,ref){
  if(!old.refs.includes(ref))throw Error('旧稿没有这条独立图片引用。');
  const status=check(old,now,ref), idf=documentIdf(now);
  const L=edge(ref.left,'l'),R=edge(ref.right,'r');
  const texts=new Set([L,R].filter(Boolean));
  const pairs=new Map();
  function textSim(a,b){
    const x=squash(a),y=squash(b),k=x+'\x00'+y;
    if(!pairs.has(k))pairs.set(k,.59*idf(x,y)+.41*similarity(x,y));
    return pairs.get(k);
  }
  const options=now.gaps.map(g=>{
    const u=edge(g.left,'l'),v=edge(g.right,'r');
    if(u)texts.add(u);if(v)texts.add(v);
    return {g,u,v,lexL:textSim(L,u),lexR:textSim(R,v),exact:duplicate(ref,g),
      titleSame:!!squash(ref.title)&&squash(g.title)===squash(ref.title),
      header:ref.title&&g.title?textSim(ref.title.slice(-105),g.title.slice(-105)):0};
  });
  return {old,now,ref,status,L,R,texts:[...texts],options};
}
function risk(a,b){
  if(norm(a)===norm(b))return '';
  // These are warning signs for a person, not an entailment or truth test.
  const withdrawn=/(?:取消|撤回|撤销|废弃|作废|失效|停用|不再|无须|无需|不必|禁止|删去|删除|不能|不会|没有|拒绝|未能|未曾|尚未|并未|无法|取代|未发生|未通过|相反|\b(?:never|no longer|not|cannot|cancel+ed|removed|obsolete|retracted|rejected|prohibited)\b)/i;
  function markers(s){return s.match(withdrawn)?.[0]?.toLowerCase()||'';}
  if(markers(a)!==markers(b))return 'changedMeaning';
  const x=squash(a),y=squash(b);
  if(x!==y&&x.length===y.length&&x.length>=6&&cp(x).sort().join('')===cp(y).sort().join(''))return 'changedOrder';
  const nums=s=>(s.normalize('NFKC').match(/\d+(?:[.]\d+)?/g)||[]).join(',');
  if(nums(a)&&nums(b)&&nums(a)!==nums(b))return 'changedNumber';
  return '';
}
function rank(input,kind='B',vectors=null){
  const {options,L,R,status,ref,now}=input, use=kind==='C'||kind==='V';
  if(use&&!vectors)throw Error('未载入本地模型');
  function pair(a,b){return .58*(a+b)/2+.42*Math.min(a,b);}
  function semantic(u,v){return u&&v?inner(vectors.get(u),vectors.get(v)):0;}
  function blend(lex,dot){return .42*lex+.58*bound((dot-.44)/.46);}
  const scored=options.map(o=>{
    const a=use?semantic(L,o.u):0,b=use?semantic(R,o.v):0;
    const l=kind==='V'?a:kind==='C'?blend(o.lexL,a):o.lexL;
    const r=kind==='V'?b:kind==='C'?blend(o.lexR,b):o.lexR;
    const title=kind==='V'?0:.065*o.header;
    const value=kind==='A'?Number(o.exact):pair(l,r)+title;
    return {...o,l,r,a,b,value};
  }).sort((x,y)=>y.value-x.value||x.g.pos-y.g.pos);
  const exact=scored.filter(o=>o.exact);
  const top=scored[0], margin=top?top.value-(scored[1]?.value||0):0;
  let stop=status.stop;
  if(!stop&&kind==='A'&&exact.length!==1)stop=exact.length?'tie':'notExact';
  if(!stop&&(!top||!L||!R))stop='oneSide';
  if(!stop&&kind!=='A'){
    const {l,r}=top;
    const repeat=scored.filter(o=>duplicate(o.g,top.g));
    const byTitle=repeat.filter(o=>o.titleSame);
    if(repeat.length>1&&(!top.titleSame||byTitle.length!==1))stop='tie';
    else if(Math.min(squash(L).length,squash(R).length)<4&&!top.exact)stop='weak';
    else if(Math.min(l,r)<.21||(l+r)/2<.42)stop='weak';
    else if(margin<.051)stop='tie';
    else if(scored.some(p=>p.l>l+.34||p.r>r+.34))stop='split';
    if(!stop&&kind==='C'&&Math.min(top.lexL,top.lexR)<.21&&Math.min(top.a,top.b)<.65)stop='weak';
    if(!stop&&kind==='C'&&(top.lexL+top.lexR)/2<.22&&Math.min(top.a,top.b)<.69)stop='weak';
  }
  if(!stop&&top&&(kind==='B'||kind==='C'))stop=risk(L,top.u)||risk(R,top.v);
  let near=[];
  if(top&&!status.stop&&kind!=='A'){
    near=now.refs.filter(f=>f.left&&f.right&&
      (literal(f.left)===literal(ref.left)||literal(f.right)===literal(ref.right))&&
      (f.section===top.g.section||squash(f.title)===squash(ref.title)));
    if(near.length&&!top.exact&&!stop)stop='possiblyPresent';
  }
  return {kind,top,scored,margin,stop,choice:stop?null:top?.g,status:{...status,suspects:status.suspects.length?status.suspects:near}};
}
function buildPatch(doc,slot,tag,meta={}){
  if(!recognize(tag))throw Error('图片引用无效。');
  if(!doc.manual.includes(slot))throw Error('这个位置已失效，请重新选择。');
  const p=slot.pos, q=slot.quote, eol=doc.rows[slot.line-1]?.eol||doc.eol;
  const blank=q?'>':'', sep=eol+blank+eol, image=q+tag;
  let chunk;
  if(slot.mode==='sentence')chunk=sep+image+sep;
  else if(slot.mode==='after')chunk=sep+image;
  else if(slot.mode==='lines'||(slot.mode==='block'&&slot.toLine-slot.fromLine===1))chunk=blank+eol+image+sep;
  else if(slot.mode==='block'&&q&&meta.origin?.right?.start===meta.origin?.end+1&&/^📎/.test(slot.right.raw.trim()))chunk=image+eol;
  else chunk=image+sep;
  return {...meta,at:p,end:p,chunk,tag,slotKey:slot.key};
}
function replacePatch(doc,ref,tag,meta={}){
  if(!doc.refs.includes(ref)||doc.raw.slice(ref.loc,ref.loc+ref.raw.length)!==ref.raw||!recognize(tag))throw Error('要更换的引用已失效。');
  if(tag===ref.raw)throw Error('图片路径没有变化。');
  return {...meta,at:ref.loc,end:ref.loc+ref.raw.length,chunk:tag,tag,slotKey:'replace@'+ref.loc};
}
function apply(doc,patches){
  const arr=[...patches].sort((a,b)=>a.at-b.at);
  let raw='',start=0,last=-1;
  for(const p of arr){
    if(p.at===last||p.at<start||p.at>p.end||p.end>doc.raw.length)throw Error('两处修改重叠，请把它们分开。');
    raw+=doc.raw.slice(start,p.at)+p.chunk;last=p.at;start=p.end;
  }
  return raw+doc.raw.slice(start);
}
return {parse,recognize,cleanPath,base,plain,squash,rewrite,check,prepare,rank,buildPatch,replacePatch,apply,inner,risk};
});
