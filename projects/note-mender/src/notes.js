/* Leave the decision to the reader. No file access or DOM in this module. */
const Notes = (() => {
  const tail = s => s.split('/').pop();
  const dir = s => s.slice(0, s.lastIndexOf('/') + 1);
  const stem = s => tail(s).replace(/\.md$/i, '');
  const norm = s => s.normalize('NFC').toLowerCase();
  function family(path) {
    return norm(stem(path)).replace(/(?:\.(?:sync|case)-conflict-\d{8}-\d{6}(?:-[\w-]+)?| ?\([^()]*conflicted copy[^()]*\)| ?\(\d+\)| - (?:copy|副本)| - conflict[-\d ]*)$/iu,'').trim();
  }
  const lines = s => s.replace(/\r\n?/g,'\n').split('\n');
  function bag(arr) {
    const m = new Map();
    for(const s of arr) m.set(s, (m.get(s)||0)+1);
    return m;
  }
  function append(map,k,v) {
    if(!map.has(k)) map.set(k,[]);
    map.get(k).push(v);
  }
  function localTarget(source, raw) {
    let beyond=0,parts = raw.startsWith('/') ? [] : dir(source).split('/').filter(Boolean);
    for(const part of raw.split('/')) {
      if(!part || part==='.') continue;
      if(part==='..') { if(!parts.length) beyond++; else parts.pop(); }
      else parts.push(part);
    }
    return {path:parts.join('/'),beyond};
  }

  // Literal links in ordinary Markdown only. Ambiguous bare names stay ambiguous.
  function parseLinks(doc, pathIndex, nameIndex) {
    const links=[];
    let fence=null;
    for(let i=0;i<doc.rows.length;i++) {
      let line=doc.rows[i];
      const f=line.replace(/^(?: {0,3}> ?)+/,"").match(/^ {0,3}(\x60{3,}|~{3,})/);
      if(fence) {
        if(f && f[1][0]===fence[0] && f[1].length>=fence.length && !line.replace(/^(?: {0,3}> ?)+/,"").slice(f[0].length).trim()) fence=null;
        continue;
      }
      if(f){fence=f[1];continue;}
      line=line.replace(/(\x60+)[^\x60]*?\1/g,'');
      for(const m of line.matchAll(/(?<!\\)(?:\[\[([^\]\n]+)\]\]|\[[^\]\n]*\]\(\s*(<[^>]+>|[^)\s]+)(?:\s+"[^"]*")?\s*\))/g)) {
        const wiki=m[1]!=null;
        const address=(wiki?m[1].split('|')[0]:m[2].replace(/^<|>$/g,'')).trim();
        let raw=address.split('#')[0].split('?')[0].trim(),fragment=address.includes('#')?address.slice(address.indexOf('#')+1):'';
        if(!raw || /^([a-z][\w+.-]*:|\/\/)/i.test(raw)) continue;
        // Track the written local wiki address, never a binary. No alias or width suffix.
        // Path comparison across a change of directory or of link syntax would require the host app.
        if(/\.(?:png|jpe?g|gif|svg|avif|webp|bmp|heic|pdf|mp3|m4a|ogg|wav|flac|mp4|webm|mov|mkv|pptx?|xlsx?|docx?|csv|zip|txt)$/i.test(raw)){
          if(wiki)doc.fileMentions.push({source:doc.id,n:i+1,address});
          else {
            // An ordinary Markdown link with the same spelling is a lead, not proof of resolution.
            try{doc.otherFiles.push({address:decodeURIComponent(address).replace(/^\.\//,''),n:i+1})}catch{}
          }
          continue;
        }
        try { raw=decodeURIComponent(raw); } catch { continue; }
        if(/\.[a-z0-9]{1,6}$/i.test(raw) && !/\.md$/i.test(raw)) continue;
        const withExt=/\.md$/i.test(raw) ? raw : raw+'.md';
        const short=wiki && !raw.includes('/');
        const relative=!short&&!raw.startsWith('/')&&(!wiki||raw.startsWith('.'));
        const {path,beyond}=short ? {path:withExt,beyond:0} : localTarget(doc.path, wiki && !raw.startsWith('.') ? '/'+withExt : withExt);
        if(!path) continue;
        if(beyond){
          // Never access a parent folder. Keep only the explicit Markdown suffix as a separate lead.
          if(relative&&/\.md$/i.test(raw))links.push({source:doc.id,n:i+1,raw:m[0],address,path,ids:[],relative:false,beyond});
          continue;
        }
        const ids=(short ? nameIndex : pathIndex).get(norm(path))||[];
        links.push({source:doc.id,n:i+1,raw:m[0],address,path,ids,relative,fragment});
      }
    }
    return links;
  }

  function index(input) {
    const docs=input.map((d,id)=>({...d,id,rows:lines(d.text),key:family(d.path),fileMentions:[],otherFiles:[]}));
    const paths=new Map(),names=new Map(),inbound=new Map(),outsideIndex=new Map();
    for(const d of docs) {append(paths,norm(d.path),d.id);append(names,norm(tail(d.path)),d.id);}
    for(const d of docs) {
      d.links=parseLinks(d,paths,names);
      // Index by group later for huge same-name buckets, avoiding a quadratic expansion.
      for(const l of d.links){
        if(l.beyond)append(outsideIndex,l.path,l);
        else if(l.ids.length===1)append(inbound,l.ids[0],l);
      }
    }
    const ambiguous=docs.flatMap(d=>d.links.filter(l=>l.ids.length>1));
    return {docs,inbound,ambiguous,outsideIndex};
  }

  function clusters({docs}) {
    const parent=docs.map(d=>d.id), reasons=docs.map(()=>new Set());
    function root(i) {
      while(i!==parent[i]) {parent[i]=parent[parent[i]];i=parent[i];}
      return i;
    }
    function join(a,b,reason) {
      const x=root(a),y=root(b);
      if(x!==y){parent[y]=x; for(const s of reasons[y])reasons[x].add(s);}
      reasons[x].add(reason);
    }
    const byKey=new Map(),byText=new Map(),anchors=new Map(),features=[];
    for(const d of docs) {
      if(d.key) {
        if(byKey.has(d.key))join(byKey.get(d.key),d.id,'同名或冲突后缀');
        else byKey.set(d.key,d.id);
      }
      if(d.text.trim()) {
        if(byText.has(d.text))join(byText.get(d.text),d.id,'全文相同');
        else byText.set(d.text,d.id);
      }
      const keys=new Set();
      let yaml=d.rows[0]==='---';
      for(const [i,line] of d.rows.entries()) {
        if(yaml){if(i>0 && /^---\s*$/.test(line))yaml=false;continue;}
        const a=line.trim();
        if(a.length>=10 && !a.startsWith('#') && !/^[-=_*~\x60 ]+$/.test(a)) keys.add(a);
      }
      features[d.id]=keys.size;
      for(const a of keys)append(anchors,a,d.id);
    }
    // Different names need two uncommon verbatim lines plus substantial overlap.
    const shared=new Map();
    for(const ids of anchors.values()) if(ids.length>1 && ids.length<=6) {
      for(let i=0;i<ids.length;i++) for(let j=0;j<i;j++) {
        const a=ids[i],b=ids[j];
        if(root(a)===root(b))continue;
        const key=a*docs.length+b, n=(shared.get(key)||0)+1;
        shared.set(key,n);
        if(n>=2 && 2*n/(features[a]+features[b])>=.60)join(a,b,'跨文件名重合');
      }
    }
    const buckets=new Map();
    for(const d of docs)append(buckets,root(d.id),d.id);
    return Array.from(buckets,([k,ids])=>({ids,reasons:[...reasons[k]]})).filter(g=>g.ids.length>1);
  }

  function subsequence(a,b) {
    let i=0;
    for(const s of b)if(i<a.length&&s===a[i])i++;
    return i===a.length;
  }
  // Use only a unique, simple ATX heading as evidence about a fragment.
  // We compare literal text here. We do not claim that a web router accepts an anchor.
  const outlines=new WeakMap();
  function outline(doc){
    const cached=outlines.get(doc);
    if(cached)return cached;
    const list=[],groups=new Map(),titles=new Set(),stack=[];
    let fence=null;
    for(let i=0;i<doc.rows.length;i++){
      const s=doc.rows[i],f=s.match(/^ {0,3}(\x60{3,}|~{3,})/);
      if(fence){
        if(f&&f[1][0]===fence[0]&&f[1].length>=fence.length&&!s.slice(f[0].length).trim())fence=null;
        continue;
      }
      if(f){fence=f[1];continue}
      const m=s.match(/^ {0,3}(#{1,6})[ \t]+(.+?)\s*$/);
      if(!m)continue;
      while(stack.length&&stack.at(-1).depth>=m[1].length)stack.pop().end=i;
      const title=m[2].replace(/\s+#+$/,'').trim(),key=title.replace(/\x60/g,'').toLowerCase().replace(/[ \t]+/g,'-');
      const row={title,start:i,end:doc.rows.length,depth:m[1].length};
      stack.push(row);list.push(row);titles.add(title);append(groups,key,row);
    }
    const info={list,groups,titles};outlines.set(doc,info);return info;
  }
  function targetDifference(db,line,other){
    const issue={...line,other};
    if(line.ids.length!==1||other.ids.length!==1){
      issue.comparison='unverified'; return issue;
    }
    const left=db.docs[line.ids[0]],right=db.docs[other.ids[0]];
    if(left.text===right.text){issue.comparison='equalText';return issue}
    if(line.fragment){
      const fragment=line.fragment.toLowerCase();
      if(/^[a-z0-9][a-z0-9-]*$/.test(fragment)){
        const a=outline(left).groups.get(fragment),b=outline(right).groups.get(fragment);
        if(a?.length===1&&b?.length===1){
          const section=(doc,r)=>doc.rows.slice(r.start,r.end).join('\n');
          issue.comparison=section(left,a[0])===section(right,b[0])?'sameSection':'differentSection';
          issue.section=[a[0].start+1,b[0].start+1];return issue;
        }
      }
      issue.comparison='uncheckedSection';return issue;
    }
    issue.comparison='differentText';
    const a=outline(left),b=outline(right);
    const first=a.list.find(row=>row.depth>1&&!b.titles.has(row.title));
    const second=b.list.find(row=>row.depth>1&&!a.titles.has(row.title));
    const sample=first||second;
    if(sample)issue.example={source:first?line.source:other.source,title:sample.title.slice(0,95),n:sample.start+1};
    return issue;
  }
  function compareFileMentions(yes,no,missing){
    if(yes.length!==1||no.length!==1||dir(yes[0].path)!==dir(no[0].path)||!no[0].fileMentions.length)return [];
    const old=new Map(),now=new Map(),ordinary=new Map(),changes=new Set(missing.map(m=>m.n)),out=[];
    for(const r of no[0].fileMentions)append(old,r.address,r.n);
    for(const r of yes[0].fileMentions)append(now,r.address,r.n);
    for(const r of yes[0].otherFiles)append(ordinary,r.address,r.n);
    for(const [address,from] of old) {
      const to=now.get(address)||[];
      if(to.length>=from.length&&!from.some(n=>changes.has(n)))continue;
      out.push({source:no[0].id,other:yes[0].id,address,n:from[0],at:to[0]||null,before:from.length,after:to.length,from,to,possible:to.length<from.length?ordinary.get(address.replace(/^\.\//,''))||[]:[]});
    }
    return out.sort((a,b)=>Number(b.before>b.after)-Number(a.before>a.after));
  }
  function simulate(db, ids, kept) {
    if(!ids.some(i=>kept.has(i)))throw Error('至少勾选一份用于比较');
    const yes=ids.filter(i=>kept.has(i)).map(i=>db.docs[i]);
    const no=ids.filter(i=>!kept.has(i)).map(i=>db.docs[i]);
    const dropped=new Set(no.map(d=>d.id));
    // A line in several kept copies is not repeated evidence within a single note.
    const coverage=new Map(), destinations=new Map();
    for(const d of yes){
      for(const [s,n] of bag(d.rows))coverage.set(s,Math.max(n,coverage.get(s)||0));
      for(const l of d.links) if(l.relative)append(destinations,l.raw,l);
    }
    const missing=[], inbound=[], context=[], structure=[], unknown=[],outside=[];
    const keptTexts=new Set(yes.map(d=>d.text));
    for(const d of no) {
      let delta=0;
      const counts=new Map();
      for(const [i,line] of d.rows.entries()) {
        if(!line.trim())continue;
        const n=(counts.get(line)||0)+1;
        counts.set(line,n);
        if(n>(coverage.get(line)||0)) {
          missing.push({source:d.id,n:i+1,line,repeated:n>1});delta++;
        }
      }
      if(!delta && !keptTexts.has(d.text)){
        let label;
        if(!d.text.trim())label='空文档也可能是待写的占位页';
        else if(yes.length>64)label='保留项过多，未检查行序';
        else if(!yes.some(k=>subsequence(d.rows.filter(s=>s.trim()), k.rows))) label='行顺序发生变化，或原文分散在多份中';
        else if(yes.some(k=>k.rows.filter(s=>s.trim()).join('\n')===d.rows.filter(s=>s.trim()).join('\n')))label='换行或空白布局不同';
        else label='非空行按原顺序出现，仍需核对上下文';
        structure.push({source:d.id,label});
      }
      for(const l of db.inbound.get(d.id)||[])if(!dropped.has(l.source))inbound.push({...l,target:d.id});
      for(const l of db.outsideIndex.get(d.path)||[])if(!dropped.has(l.source))outside.push({...l,target:d.id});
      for(const l of d.links)if(l.relative) {
        const dest=destinations.get(l.raw);
        if(dest?.length && !dest.some(other=>other.path===l.path))context.push(targetDifference(db,l,dest[0]));
      }
    }
    if(no.length)for(const l of db.ambiguous)if(!dropped.has(l.source)&&l.ids.some(id=>dropped.has(id)))unknown.push(l);
    const rank={differentText:0,differentSection:0,uncheckedSection:1,sameSection:2,equalText:3,unverified:4};
    context.sort((a,b)=>rank[a.comparison]-rank[b.comparison]);
    const attachments=compareFileMentions(yes,no,missing);
    return {missing,inbound,context,structure,unknown,outside,attachments,yes,no};
  }
  return {index,clusters,simulate,stem,tail,dir,family};
})();
if(typeof module!=='undefined')module.exports=Notes;
