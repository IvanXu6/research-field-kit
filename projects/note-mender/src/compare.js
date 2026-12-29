'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const icon=x=>'<svg class="ico" aria-hidden="true"><use href="#'+x+'"/></svg>';
const label=i=>i<26?String.fromCharCode(i+65):String(i+1);
const btn=(action,title,cls='',extra='')=>'<button type="button" data-action="'+action+'" class="'+cls+'" '+extra+'>'+title+'</button>';
const time=t=>t?new Intl.DateTimeFormat('zh-CN',{
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
}).format(new Date(t)):'时间未知';
let db,groups,pos,sample,source,skips=[],loose=false,loading=false,toastTimer;
const active=()=>groups[pos], doc=i=>db.docs[i];
function toast(t){clearTimeout(toastTimer);$('toast').textContent=t;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,2800);}
function modal(title,body){
  $('heading').textContent=title;$('body').innerHTML=body;
  if(!$('modal').open)$('modal').showModal();
  $('body').scrollTop=0;
}
function initGroup(g){
  g.ids.sort((a,b)=>doc(b).mtime-doc(a).mtime||doc(a).path.localeCompare(doc(b).path,'zh'));
  g.name=g.study||Notes.stem(doc(g.ids[0]).path);
  g.kept=new Set(g.ids.slice(0,1));g.done=false;
  g.same=g.ids.every(i=>doc(i).text===doc(g.ids[0]).text);
  const seen=new Set();
  g.noSharedLines=!g.same && !g.ids.some(i=>{
    const rowSet=new Set(doc(i).rows.filter(s=>s.trim()));
    for(const s of rowSet)if(seen.has(s))return true;
    for(const s of rowSet)seen.add(s);
    return false;
  });
  return g;
}
function start(input,caption,isSample,ignored=[],flat=false,exercise=null) {
  clearTimeout(toastTimer);$('toast').hidden=true;
  const next=Notes.index(input),found=exercise||Notes.clusters(next);
  sample=isSample;source=caption;skips=ignored;loose=flat;
  db=next;groups=found.map(initGroup);pos=0;
  if(!sample)groups.sort((a,b)=>Number(a.noSharedLines)-Number(b.noSharedLines));
  $('find').value='';
  $('notice').hidden=!(skips.length||loose);
  $('notice').innerHTML=(loose?'单独选文件时缺少目录信息，引用检查不完整。 ':'')+(skips.length?btn('skips','跳过了 '+skips.length+' 项，查看原因','textLink'):'');
  $('restore').hidden=sample;$('tryPhoto').hidden=!sample;
  render();
}
function navigation(){
  const done=groups.filter(g=>g.done).length;
  $('library').textContent=source+' · '+db.docs.length+' 篇';
  $('progress').textContent=done+' / '+groups.length+' 已核对';
  $('count').textContent=done;
  $('find').hidden=groups.length<8;
  const query=$('find').value.trim().toLowerCase();
  $('groups').innerHTML=groups.map((g,i)=>{
    if(query&&!g.ids.some(id=>doc(id).path.toLowerCase().includes(query)))return '';
    const kind=g.study?'预选对照':g.manual?'手选':g.noSharedLines?'未见相同行':g.same?'全文相同':g.reasons.includes('跨文件名重合')?'改名或重合':'名称相近';
    return btn('select', '<span class="seq">'+(g.done?icon('check'):String(i+1).padStart(2,'0'))+'</span><span class="navtitle"><b>'+esc(g.name)+'</b><small>'+g.ids.length+' 份 · '+kind+'</small></span>'+icon('right'),'item'+(i===pos?' current':'')+(g.done?' done':''),'data-i="'+i+'"'+(i===pos?' aria-current="true"':''));
  }).join('')||'<span class="soft">'+(query?'没有匹配的路径':'未找到相似笔记')+'</span>';
}
function card(d,g) {
  const id=d.id,i=g.ids.indexOf(id),checked=g.kept.has(id);
  const date=time(d.mtime);
  const newest=i===0 && d.mtime>doc(g.ids[1]).mtime;
  const title='<b>'+esc(d.path)+'</b><small>'+icon('clock')+date+(newest?' · 较新':!sample&&i===0?' · 时间相同，按路径排序':'')+'</small>';
  return '<div class="copy'+(checked?' chosen':'')+'"><label><input type="checkbox" data-id="'+id+'" '+(checked?'checked ':'')+'aria-label="保留 '+esc(d.path)+'"><span class="check">'+icon('check')+'</span><span class="letter">'+label(i)+'</span><span class="name">'+title+'</span></label>'+
    btn('only','只留 '+label(i),'only','data-id="'+id+'" aria-label="仅保留 '+esc(d.path)+'" aria-pressed="'+(g.kept.size===1&&checked)+'"')+'</div>';
}
function refName(i,g=active()){
  const k=g.ids.indexOf(i);return (k<0?'':label(k)+' · ')+esc(doc(i).path);
}
function focusText(s){
  return esc(s).replace(/\t/g,'<span class="space">⇥</span>').replace(/ +$/g,w=>'<span class="space">'+'·'.repeat(w.length)+'</span>');
}
function contextVerdict(c) {
  const labels={
    equalText:'对应文件的路径不同，全文相同',
    sameSection:'两边同名小节的原文相同，差异在别处',
    differentSection:'两边同名小节的原文不同',
    uncheckedSection:'文件内容不同，所指小节还需核对',
    differentText:'按所在目录查找，两个目标文件内容不同',
    unverified:'按目录推算路径不同，未能核实两份目标'
  };
  return labels[c.comparison];
}
function describeContext(c,g) {
  if(!c.example)return contextVerdict(c);
  return contextVerdict(c)+'。只有 '+label(g.ids.indexOf(c.example.source))+' 的目标文件有这个小节标题「'+c.example.title+'」（第 '+c.example.n+' 行）';
}
function attachmentText(g,x,full=false){
  const old=label(g.ids.indexOf(x.source)),now=label(g.ids.indexOf(x.other));
  const hint=lines=>full?lines.join('、'):lines.slice(0,6).join('、')+(lines.length>6?'…':'');
  const loc=(name,rows)=>name+' 第 '+hint([...new Set(rows)])+' 行';
  if(x.possible.length)return loc(old,x.from)+'的双括号引用变少了。'+loc(now,x.possible)+'有同样路径的普通链接，请在原应用点开核实。';
  if(x.before===1&&x.after===1)return loc(old,x.from)+'的附件路径仍在 '+loc(now,x.to);
  if(x.before===1&&!x.after)return '只在 '+loc(old,x.from)+'找到这种写法';
  return loc(old,x.from)+'中出现 '+x.before+' 次，'+(x.after?loc(now,x.to)+'中有 '+x.after+' 次':now+' 里没找到这种写法');
}
function titleFor(g,r){
  const who=g.ids.filter(id=>g.kept.has(id)).map(id=>label(g.ids.indexOf(id)));
  const plan=who.length>3?'留 '+who.length+' 份':'只留 '+who.join('、');
  if(!r.no.length)return '每份都保留';
  const less=r.attachments.filter(x=>x.before>x.after);
  if(less.length===1&&less[0].possible.length)return '有不同写法的附件链接，核对去向';
  if(less.length===1&&less[0].after===0)return label(g.ids.indexOf(less[0].other))+' 里没找到同样的附件写法';
  if(less.length)return '有 '+less.length+' 条附件路径引用变少了';
  if(r.attachments.length&&r.attachments.length===1&&!r.inbound.length&&!r.outside.length)return '原句有变化，附件路径还在';
  if(r.missing.length>2&&r.inbound.length)return plan+'，还有 '+r.inbound.length+' 处引用要核对';
  if(r.missing.length>2&&r.outside.length)return plan+'，有 '+r.outside.length+' 处旧路径待核对';
  if(r.missing.length>2)return plan+'，有 '+r.missing.length+' 行找不到相同原文';
  if(r.missing.length)return plan+'，会少 '+r.missing.length+' 行原文';
  if(r.context.some(x=>['differentText','differentSection'].includes(x.comparison)))return '同一条链接，去向不同';
  if(r.inbound.length)return plan+'，其他笔记可能打不开链接';
  if(r.outside.length)return plan+'，有 '+r.outside.length+' 处旧路径待核对';
  if(r.context.length)return '文件夹不同，再看链接指向哪一份';
  if(r.unknown.length)return '同名链接的去向不确定';
  if(r.structure.length)return '原句都在，再看看顺序和格式';
  return '全文相同，仍要核对用途';
}
function impacts(g,r,all=false) {
  const {missing,inbound,context,structure,unknown,outside,attachments,no,yes}=r;
  const tip=(lead,rest,ic='link')=>'<div class="note">'+icon(ic)+'<div><strong>'+lead+'</strong>'+rest+'</div></div>';
  const evidence=(row,body)=>'<div class="evidence"><div class="origin">'+refName(row.source)+' · 第 '+row.n+' 行'+(row.repeated?' · 重复次数减少':'')+'</div>'+body+'</div>';
  const head='<div class="impactHeader">'+icon(no.length?'diff':'check')+'<h2>'+titleFor(g,r)+'</h2></div>';
  const items=[];
  let left=all?200:5,rest=0;
  function show(list,fn,limit=left){
    const n=Math.max(0,Math.min(limit,left,list.length));
    for(let i=0;i<n;i++)items.push(fn(list[i]));
    rest+=list.length-n;left-=n;
  }
  if(!no.length)items.push('<p class="caption">所有内容和链接都留在原处。若两份各有用途，就记下这个选择。</p>');
  if(attachments.length){
    const row=x=>'<div class="fileLine'+(x.before<=x.after?' present':'')+'"><code>'+esc(x.address)+'</code><div>'+esc(attachmentText(g,x))+'</div>'+
      (attachments.length===1&&x.before===1&&(x.after===1||x.possible.length===1)?'<div class="keptLink">'+[x.source,x.other].map(id=>'<div>'+label(g.ids.indexOf(id))+'<code>'+focusText(doc(id).rows[(id===x.source?x.n:x.at||x.possible[0])-1].slice(0,160))+'</code></div>').join('')+'</div>':'')+'</div>';
    const visible=all?Math.min(120,attachments.length):Math.min(3,attachments.length);
    items.push('<div class="mentions">'+attachments.slice(0,visible).map(row).join('')+
      '<div class="limit">只核对笔记中的 [[附件路径]]。改名或换了写法需另查，未读取附件。</div></div>');
    rest+=attachments.length-visible;
  }
  if(g.ids.length===2 && missing.length>0 && missing.length<=2){
    const reverse=Notes.simulate(db,g.ids,new Set([no[0].id]));
    const view=(m,mode)=>'<div class="pair '+mode+'"><small>'+(mode==='gone'?'遗漏':'保留')+' · '+label(g.ids.indexOf(m.source))+' 第 '+m.n+' 行</small><code>'+focusText(m.line)+'</code></div>';
    items.push('<div class="pairs">'+missing.map(m=>view(m,'gone')).join('')+(reverse.missing.length<=2?reverse.missing.map(m=>view(m,'stays')).join(''):'')+'</div>');
  }else if(missing.length&&missing.length<=2)show(missing,m=>evidence(m,'<div class="lost"><span>−</span><code>'+focusText(m.line)+'</code></div>'));
  if(inbound.length===1)show(inbound,l=>tip('《'+esc(Notes.stem(doc(l.source).path))+'》还在引用 '+label(g.ids.indexOf(l.target))+'，移走它可能断链。','<details><summary>'+refName(l.source)+' · 第 '+l.n+' 行</summary><code>'+esc(l.raw)+'</code></details>'));
  else if(inbound.length){
    const bySource=new Map();
    for(const l of inbound){
      if(!bySource.has(l.source))bySource.set(l.source,[]);
      bySource.get(l.source).push(l);
    }
    const panel=[...bySource].slice(0,all?200:4).map(([source,links])=>{
      const nums=[...new Set(links.map(x=>x.n))];
      return '<details><summary>'+refName(source)+' · 第 '+nums.slice(0,8).join('、')+(nums.length>8?'…':'')+' 行</summary>'+
        links.slice(0,20).map(l=>'<code>'+esc(l.raw)+'</code>').join('')+(links.length>20?'<small>其余引用见核对单</small>':'')+'</details>';
    });
    const total=bySource.size;
    items.push(tip('移走未选稿，'+total+' 篇笔记里的 '+inbound.length+' 处链接会失去原目标。',panel.join('')+(total>panel.length?'<small>另有 '+(total-panel.length)+' 篇，见核对单</small>':'')));
  }
  if(outside.length)show(outside,l=>tip('这条链接原本就指向所选文件夹之外。','<div>'+refName(l.source)+' · 第 '+l.n+' 行</div><code>'+esc(l.address)+'</code><div>末尾与 '+label(g.ids.indexOf(l.target))+' 的路径相同。请核对它原本想指向哪份。</div>'),all?Math.max(1,Math.min(40,left)):1);
  if(missing.length>2){
    const startAt=items.length;
    items.push('<div class="explainRows">'+(inbound.length||outside.length||attachments.length?'<strong>'+missing.length+' 行找不到相同原文。</strong>':'')+'改写、标点变化和减少的重复行也算在内。</div>');
    show(missing,m=>evidence(m,'<div class="lost"><span>−</span><code>'+focusText(m.line)+'</code></div>'),all?Math.min(100,left):inbound.length||outside.length?2:3);
    if(attachments.length&&!all){
      const part=items.splice(startAt);
      items.push('<details class="uncertain wording"><summary>查看 '+missing.length+' 行原文差异（含排版）</summary><span>橙色标出逐行差异，包括排版变化。</span>'+part.slice(1).join('')+'</details>');
    }
  }
  if(context.length){
    // Repeated mentions of the same destination should not bury a different destination.
    const byTarget=new Map();
    for(const c of context){
      const key=JSON.stringify([c.source,c.other.source,c.path,c.other.path,c.fragment]);
      if(!byTarget.has(key))byTarget.set(key,{...c,numbers:[]});
      byTarget.get(key).numbers.push(c.n);
    }
    const entries=[...byTarget.values()],known=entries.filter(c=>c.comparison!=='unverified');
    const unresolved=entries.filter(c=>c.comparison==='unverified');
    const row=c=>{
      const alt=c.other;
      const target=(l,num)=>{
        const first=l.ids.length===1?doc(l.ids[0]).rows.find(s=>/^#\s+/.test(s))?.replace(/^#\s+/,'').slice(0,48):null;
        return '<div class="target">'+label(g.ids.indexOf(l.source))+' '+icon('go')+' <b>'+esc(l.path)+'</b>'+(!l.ids.length?' （未读到）':l.ids.length>1?' （重名）':num?' · 第 '+num+' 行':first?'《'+esc(first)+'》':'')+'</div>';
      };
      const what=c.example?'<div class="topic">只有 '+label(g.ids.indexOf(c.example.source))+' 的目标文件有这个小节标题<strong>'+esc(c.example.title)+' · 第 '+c.example.n+' 行</strong></div>':'';
      const from='<div>'+label(g.ids.indexOf(c.source))+' 的第 '+c.numbers.slice(0,12).join('、')+(c.numbers.length>12?'…':'')+' 行 · <code>'+esc(c.address)+'</code></div>';
      return tip(esc(contextVerdict(c)),from+target(alt,c.section?.[1])+target(c,c.section?.[0])+what,'fork');
    };
    if(known.length)show(known,row);
    if(unresolved.length){
      if(all)show(unresolved,row);
      else items.push('<details class="uncertain"><summary>'+unresolved.length+' 个目标未能核实，展开看路径</summary>'+unresolved.slice(0,10).map(row).join('')+(unresolved.length>10?'<small>其余路径见核对单</small>':'')+'</details>');
    }
  }
  if(unknown.length)show(unknown,l=>tip('短链接或大小写有歧义，去向可能改变','<div>'+refName(l.source)+' · 第 '+l.n+' 行</div><code>'+esc(l.raw)+'</code>'));
  if(structure.length)show(structure,l=>tip(esc(l.label),'<div>'+refName(l.source)+'</div>','diff'));
  if(!items.length&&no.length)items.push('<p class="caption">已读文件中没发现指向未选路径的明确引用。库外链接、插件和同名页面的用途仍需人工确认。</p>');
  if(rest)items.push(all?'<p>页面另有 '+rest+' 条未展开，可从核对单导出完整列表。</p>':btn('more','再看 '+rest+' 条线索 '+icon('right'),'textLink'));
  const tally=[inbound.length?'路径引用 '+inbound.length:'',outside.length?'范围外同名路径 '+outside.length:'',context.length?'相对链接 '+context.length:'',unknown.length?'歧义 '+unknown.length:'',structure.length?'结构 '+structure.length:''].filter(Boolean);
  return '<div class="impact'+(!no.length?' kept':missing.length||context.some(x=>x.comparison!=='unverified')||inbound.length?' risk':' neutral')+'">'+head+items.join('')+
    (rest&&tally.length?'<div class="fine">'+tally.join('　')+'</div>':'')+'</div>';
}
function pairDialog(g) {
  if(g.ids.length!==2||g.kept.size!==1)return;
  const kept=doc(g.ids.find(id=>g.kept.has(id)));
  const backup=doc(g.ids.find(id=>!g.kept.has(id)));
  modal('把两份稿件交给补图工具',
    '<p>有图的旧稿　'+esc(backup.path)+'</p><p>准备保留的稿件　'+esc(kept.path)+'</p>'+
    '<p>下载后打开「图归原处」，点「打开我的稿件 → 读取两版对照文件」。如果方向反了，先返回更换勾选。</p>'+
    '<p class="help">对照文件包含两份完整正文和文件名，没有加密，不含图片。请保存在私人目录。</p>'+
    '<div class="handoff">'+btn('savePair','下载两版对照文件','primary')+'<a target="_blank" rel="noopener" href="repair.html">打开图归原处 ↗</a></div>');
}
function savePair(g) {
  if(g.ids.length!==2||g.kept.size!==1)return;
  const project=d=>({name:Notes.tail(d.path),raw:d.text});
  const pair={schema:'note-mender/pair/1',
      old:project(doc(g.ids.find(id=>!g.kept.has(id)))),
      now:project(doc(g.ids.find(id=>g.kept.has(id))))};
  const url=URL.createObjectURL(new Blob([JSON.stringify(pair)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='note-pair.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

function render(){
  navigation();const g=active();
  if(!g&&db.docs.length===2){
    $('work').innerHTML='<div class="empty"><h1>直接对照这两篇</h1><p>自动分组没把它们配成一对。可以手动比较。</p>'+
    '<div class="twoFiles">'+db.docs.map(x=>'<div>'+icon('sheet')+esc(x.path)+'</div>').join('')+'</div>'+btn('two','比较这两篇','primary')+'</div>';
    return;
  }
  if(!g){$('work').innerHTML='<div class="empty"><h1>没找到相似笔记</h1><p>文件同名、正文相同或有多行重合时会在这里列出。改名或重写过的稿子可能漏掉。可以自己选两份。</p>'+btn('manual','手选笔记比较','primary')+'</div>';return;}
  const r=Notes.simulate(db,g.ids,g.kept);
  $('work').innerHTML='<div class="worktop"><div class="kicker">'+(g.study?'附件对照':sample?(g.manual?'手选样例':'维护示例'):'本地 · 只读')+'　/　第 '+(pos+1)+' 组'+'</div><div class="arrows">'+
   btn('prev',icon('left'),'plain','aria-label="上一组" '+(pos===0?'disabled':''))+btn('next',icon('right'),'plain','aria-label="下一组" '+(pos===groups.length-1?'disabled':''))+'</div></div>'+
   '<div class="heading"><h1 tabindex="-1" id="caseName">'+esc(g.name)+'</h1>'+btn('original',icon('sheet')+' 看原文','textLink')+'</div>'+
   (sample&&pos===0?'<p class="prompt">旧稿多了两张图，新稿改了入口。先看看哪张图还值得补。</p>':g.noSharedLines?'<p class="prompt">没找到相同的非空行。这几份可能是各自独立的笔记。</p>':'')+
   '<div class="choiceHead"><strong>'+(sample?'勾选想留的笔记':'预览勾选后的结果')+'</strong>'+btn('all',icon('check')+' 全部保留','textLink')+'</div>'+
   '<div class="versions">'+g.ids.map(i=>card(doc(i),g)).join('')+'</div>'+
   '<div id="impact" aria-live="polite">'+impacts(g,r)+'</div>'+
   '<div class="finish"><span>'+icon('shield')+(g.done?'此方案已记入核对单':'只记选择，不改文件')+'</span>'+
    (g.ids.length===2&&g.kept.size===1&&r.no.some(d=>/!\[/.test(d.text))?btn('pair','把两版交给补图','outline'):'')+
    btn(g.done?'undo':'record',g.done?'撤销记录':'记下方案'+(groups.length>1?' '+icon('go'):''),g.done?'outline':'primary')+'</div>';
}
function go(i){
  if(!groups[i])return;
  clearTimeout(toastTimer);$('toast').hidden=true;
  pos=i;$('find').value='';render();const c=$('groups').querySelector('.current'),s=$('groups');
  if(c){if(c.offsetLeft<s.scrollLeft||c.offsetLeft+c.offsetWidth>s.scrollLeft+s.clientWidth)s.scrollLeft=c.offsetLeft;
    if(c.offsetTop<s.scrollTop||c.offsetTop+c.offsetHeight>s.scrollTop+s.clientHeight)s.scrollTop=c.offsetTop;}
  window.scrollTo(0,0);$('caseName')?.focus({preventScroll:true});
}
function change(ids,focus){
  const g=active();
  clearTimeout(toastTimer);$('toast').hidden=true;
  const next=new Set(ids),versionScroll=$('work').querySelector('.versions').scrollTop;
  if(next.size===g.kept.size&&[...next].every(x=>g.kept.has(x)))return;
  if(g.done)toast('选择已改变。请重新记下方案。');
  g.kept=next;g.done=false;render();
  $('work').querySelector('.versions').scrollTop=versionScroll;
  if(focus)$( 'work').querySelector(focus)?.focus({preventScroll:true});
}
function fileView(g){
  const r=Notes.simulate(db,g.ids,g.kept);
  const misses=new Set(r.missing.map(m=>m.source+':'+m.n));
  modal('对照原文','<div class="help">橙色标出按当前选择会少掉的行。换一种写法也会产生差异。</div><div id="viewer"></div>');
  const area=$('viewer');
  const choose=()=> {
    const items=g.ids.length>2?[Number($('chooseFile').value)]:g.ids;
    $('sheets').innerHTML=items.map(i=>'<div class="page"><h3>'+refName(i)+' · '+(g.kept.has(i)?'留':'未选')+'</h3><pre>'+
     doc(i).rows.map((line,j)=>'<span class="line '+(misses.has(i+':'+(j+1))?'mark':'')+'"><small>'+(j+1)+'</small><code>'+focusText(line)+'</code></span>').join('')+'</pre></div>').join('');
  };
  area.innerHTML=(g.ids.length>2?'<select id="chooseFile" aria-label="选择要看的文件">'+g.ids.map(i=>'<option value="'+i+'">'+refName(i)+'</option>').join('')+'</select>':'')+'<div id="sheets"></div>';
  if($('chooseFile'))$('chooseFile').onchange=choose;
  choose();
}
function record() {
  const g=active();g.done=true;
  const next=groups.findIndex((h,i)=>i>pos&&!h.done);
  const j=next<0?groups.findIndex(h=>!h.done):next;
  if(j>=0){go(j);toast('已记下《'+g.name+'》。可从核对单返回改选。');}
  else {render();report();}
}
function block(g) {
  const r=Notes.simulate(db,g.ids,g.kept);
  const rows=['《'+g.name+'》 '+(g.done?'已记录':'预览中，尚未记录')];
  for(const i of g.ids)rows.push((g.kept.has(i)?'  留下  ':'  未选  ')+doc(i).path);
  rows.push('  '+titleFor(g,r));
  const line=x=>doc(x.source).path+' L'+x.n;
  if(r.attachments.length)rows.push('  仅核对同目录两篇中的 [[附件路径]]，附件未读入。改名或改用其他写法需另查。');
  for(const x of r.attachments)rows.push('  '+x.address+' · '+attachmentText(g,x,true)+' · '+doc(x.source).path+' → '+doc(x.other).path);
  for(const l of r.inbound)rows.push('  引用未选文件 · '+line(l)+' → '+doc(l.target).path);
  for(const l of r.outside)rows.push('  原本就在所选范围外，去向待核实 · '+line(l)+' | '+l.address+' | 路径末尾与 '+doc(l.target).path+' 相同');
  for(const l of r.context)rows.push('  '+describeContext(l,g)+' · '+line(l)+' | '+l.address+' → '+l.path+' / '+line(l.other)+' → '+l.other.path);
  for(const l of r.unknown)rows.push('  可能有歧义 · '+line(l)+' | '+l.raw);
  for(const l of r.structure)rows.push('  '+doc(l.source).path+' · '+l.label);
  if(r.missing.length)rows.push('  找不到相同原文的行共 '+r.missing.length+' 条，含改写和重复次数的变化。');
  for(const m of r.missing)rows.push('  原文差异 · '+line(m)+' | '+m.line);
  return rows.join('\n');
}
function saveReport(){
  const selected=groups.filter(g=>g.done);
  const out=['留哪份 · '+source+' · '+selected.length+' 组已记录',
    '每组单独比较，未对原文件执行任何操作。若合并或改名，请重新检查正文和引用。',
    '这份本地记录包含路径与笔记片段。'+(loose?'所选文件不含完整目录。':''),
    ...(skips.length?['跳过 '+skips.length+' 项\n'+skips.join('\n')]:[]),...selected.map(block)].join('\n\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF'+out],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='留哪份-核对单.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function report(){
  const done=groups.filter(g=>g.done);
  modal('核对单 · '+done.length+' 组','<p>这里只记下你的选择。关闭页面后记录会清空。</p>'+
    (done.length?'<div class="records">'+groups.map((g,i)=>g.done?btn('revisit','<span><b>'+esc(g.name)+'</b><small>'+esc(titleFor(g,Notes.simulate(db,g.ids,g.kept)))+'</small></span>'+icon('right'),'record','data-i="'+i+'"'):'').join('')+'</div><p class="help">下载的文本含相对路径和可能遗漏的原句，请妥善保管。每组独立检查，未模拟同时改动多组的结果。</p>'+btn('download',icon('down')+' 下载核对单 .txt','primary'):
    '<p>试着在笔记下方点击「记下方案」，就能在这里回看。</p>'+btn('close','回到笔记','outline')));
}
function manual(){
  const selected=new Set();
  modal('手选笔记比较','<p>从已读笔记里选 2 到 12 篇。改过名字或大幅重写的稿子可能没分到一组。可以分两次搜索，已勾选的会保留。</p>'+
    '<input id="filter" type="search" placeholder="按文件名或路径查找" aria-label="查找笔记"><div id="matches"></div><div class="dialogActions"><span id="qty"></span>'+btn('run','比较所选','primary','id="run" disabled')+'</div>');
  function refresh(){
    const q=$('filter').value.toLowerCase();
    const list=db.docs.filter(d=>d.path.toLowerCase().includes(q));
    $('matches').innerHTML=list.slice(0,120).map(d=>'<label><input type="checkbox" value="'+d.id+'" '+(selected.has(d.id)?'checked':'')+'>'+esc(d.path)+'</label>').join('')+(list.length>120?'<p>显示前 120 项，输入更完整的路径可缩小范围。</p>':list.length?'':'未找到匹配项');
    status();
  }
  function status(){$('qty').textContent='已选 '+selected.size+' 篇';$('run').disabled=selected.size<2||selected.size>12;}
  $('filter').oninput=refresh;
  $('matches').onchange=e=>{const id=+e.target.value;if(e.target.checked)selected.add(id);else selected.delete(id);status();};
  $('run').onclick=()=>{groups.push(initGroup({ids:[...selected],manual:true,reasons:['手选']}));$('modal').close();go(groups.length-1);};
  refresh();$('filter').focus();
}
function help(){
  modal('两份都写过，怎么选？','<p>勾选准备留下的文件。页面会指出这样选会少哪些原句、哪些链接可能断开。点「看原文」可以从头读到尾。所有勾选只改变预览。</p>'+
  '<h3>为什么分到一起？</h3><p>同名、带常见冲突后缀、全文相同，或共享多行少见的文字。也可能是不同分馆各用一份的说明。首屏先试只留修改时间较新的文件，时间相同时按路径排序。时间按设备的本地时区显示。</p>'+
  '<h3>什么算少一行？</h3><p>逐份检查你没有勾选的笔记。保留稿里没有完全相同的这一行，或重复次数少了，就标出来。两篇未选稿都少同一句会列两次。空行不计数，标点、缩进和属性算在内。改写过的句子也可能被标出。</p>'+
  '<h3>附件对照怎么试？</h3><p>从内置样例点「附件对照」。两组共用同一份备份 B。第一组在新版 A 里模拟去掉一行，第二组只加了引用符号。两组都已手动配好。这两篇馆内巡查记录是自编样例。</p>'+
  '<h3>图片引用还在吗？</h3><p>同一文件夹里两篇笔记互相比较时，另查 [[截图.png]]、![[图纸.pdf]] 这类常见附件双链。只对照写出的路径和次数，别名与显示尺寸不计。另一篇如果用普通链接写了同一路径，会标出行号让你核对。换了文件名、改用普通链接、移动文件或同时比较多篇时，请在原应用里核对。页面不打开附件。</p>'+
  '<h3>哪些地方还要自己看？</h3><p>只看本次读入的 Markdown 文件。检查常见的双链和相对路径，遇到 #boxshadow 这样的简单锚点，会按唯一的同名标题比较小节原文。标题实际能否跳转、站点重写和复杂 Markdown 要在原应用确认。路径超出文件夹时，只提示末尾与未选稿相同的 .md 路径。已被覆盖的内容要从备份或版本历史里找。</p>'+
  '<p class="help">全程在本机处理。换库或刷新页面会清空选择，需要保留时先下载核对单。</p>');
}
function openDialog() {
  modal('打开本地笔记','<p>选一个笔记库的副本。保留目录结构，才能知道其他笔记的链接指向谁。</p>'+
  '<div class="openButtons">'+btn('dir',icon('folder')+' 选择文件夹','primary')+btn('files',icon('sheet')+' 选择几篇 .md','outline')+'</div>'+
  '<p class="help">浏览器可能显示「上传」。文件由此离线页面读取，不会发送到网络。只读 UTF-8 的 .md 文件，跳过隐藏目录。最多 6,000 篇，共 48 MiB，每篇至多 1 MiB。</p>'+
  '<p class="help">换库会清空当前选择。'+(!sample?'也可以返回内置样例。':'')+'</p>'+(!sample?btn('restore','返回样例','textLink'):''));
}
async function pick(input,flat) {
  if(loading)return;
  const files=Array.from(input.files);input.value='';
  if(!files.length)return;
  loading=true;
  modal('正在读取笔记','<p id="reading">正在检查文件名…</p>'+btn('close','取消','outline'));
  const ignored=[], good=[],seen=new Set();let total=0;
  const root=flat?'手选文件':files[0].webkitRelativePath.split('/')[0];
  try{
    for(const f of files){
      const path=flat?f.name:f.webkitRelativePath.split('/').slice(1).join('/');
      if(!/\.md$/i.test(path))continue;
      if(path.split('/').some(x=>x.startsWith('.'))){ignored.push('隐藏路径 · '+path);continue;}
      if(f.size>1048576){ignored.push('大于 1 MiB · '+path);continue;}
      if(seen.has(path))throw Error('有同名文件。请选择它们共同的上级文件夹来保留路径。');
      total+=f.size;seen.add(path);good.push({path,f});
    }
    if(good.length>6000||total>48*1048576)throw Error('请选择较小的子文件夹。本页一次最多读 6,000 篇、共 48 MiB。');
    const docs=[];let rowCount=0;
    for(let i=0;i<good.length;i+=24){
      if(!$('modal').open||!$('reading'))return;
      $('reading').textContent='已读 '+i+' / '+good.length+' 篇';
      const batch=await Promise.all(good.slice(i,i+24).map(async ({path,f})=>{
        try {
          const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await f.arrayBuffer());
          if(text.includes('\x00'))throw Error();
          return {path,text,mtime:f.lastModified};
        }catch{ignored.push('无法读取或非 UTF-8 · '+path);return null;}
      }));
      for(const d of batch)if(d){docs.push(d);rowCount+=1+(d.text.match(/\n|\r(?!\n)/g)||[]).length;}
      if(rowCount>650000)throw Error('超过 65 万行，请改选较小的子文件夹。');
    }
    if(!$('modal').open||!$('reading'))return;
    if(!docs.length)throw Error('这里没有可读的 UTF-8 .md 文件。'+(ignored.length?'已跳过 '+ignored.length+' 个隐藏、过大或无法读取的文件。':''));
    start(docs,root,false,ignored,flat);
    $('modal').close();window.scrollTo(0,0);
    toast('读入 '+docs.length+' 篇，找到 '+groups.length+' 组可比较的笔记');
  }catch(e){modal('未换库','<p>'+esc(e.message)+'</p>'+btn('retry','重新选择','primary'));}
  finally{loading=false;}
}
$('directory').onchange=e=>pick(e.target,false);
$('files').onchange=e=>pick(e.target,true);
$('dismiss').onclick=()=>$('modal').close();
$('open').onclick=openDialog;$('about').onclick=help;$('report').onclick=report;
$('manual').onclick=manual;
$('find').oninput=()=>{navigation();$('groups').scrollTop=0;$('groups').scrollLeft=0;};
function showPhotoCase(){
  if(groups?.some(g=>g.done)&&!confirm('切换到附件对照会清空核对单，继续吗？'))return;
  const a=photoCase;
  // Two preselected contrasts share the same source. Neither is an automatic match.
  start([
    {path:'去掉一行 · '+a.path,mtime:a.mtime,text:a.removed},
    {path:a.backup,mtime:a.mtime-60000,text:a.old},
    {path:'只改排版 · '+a.path,mtime:a.mtime,text:a.formatted}
  ],'附件对照',false,[],false,[
    {ids:[0,1],study:'模拟去掉图片引用',reasons:[],manual:true},
    {ids:[2,1],study:'只改排版',reasons:[],manual:true}
  ]);
  go(0);
}
$('tryPhoto').onclick=showPhotoCase;
function restore() {
  if(!sample&&groups.some(g=>g.done)&&!confirm('返回样例将清空当前核对单，继续吗？'))return;
  if(window.location.hash==='#photo')window.location.hash='';
  $('modal').close();start(demo,'内置样例',true);window.scrollTo(0,0);
}
$('restore').onclick=restore;
$('work').onchange=e=>{
  if(!e.target.matches('input[data-id]'))return;
  const id=+e.target.dataset.id,ids=new Set(active().kept);
  if(e.target.checked)ids.add(id);else ids.delete(id);
  if(!ids.size){e.target.checked=true;toast('至少留一份。用右侧的「只留」按钮切换。');return;}
  change(ids,'input[data-id="'+id+'"]');
};
document.addEventListener('click',e=>{
  const el=e.target.closest('button[data-action]');if(!el)return;
  const {action,id,i}=el.dataset,g=active();
  switch(action){
    case 'select':go(+i);break;
    case 'prev':go(pos-1);break;
    case 'next':go(pos+1);break;
    case 'only':change([+id],'button[data-id="'+id+'"]');break;
    case 'all':change(g.ids,'[data-action="all"]');break;
    case 'more':modal('对照结果',impacts(g,Notes.simulate(db,g.ids,g.kept),true));break;
    case 'original':fileView(g);break;
    case 'undo':g.done=false;render();toast('已从核对单移除，勾选仍保留。');break;
    case 'record':record();break;
    case 'revisit':$('modal').close();go(+i);break;
    case 'manual':manual();break;
    case 'two':if(db.docs.length===2&&!groups.length){groups.push(initGroup({ids:[0,1],manual:true,reasons:['手选']}));go(0);}break;
    case 'download':saveReport();break;
    case 'pair':pairDialog(g);break;
    case 'savePair':savePair(g);break;
    case 'close':$('modal').close();break;
    case 'retry':openDialog();break;
    case 'dir':$('directory').click();break;
    case 'files':$('files').click();break;
    case 'restore':restore();break;
    case 'skips':modal('本次跳过','<p class="help">未读入的文件不会参与比较或链接检查。</p><pre>'+esc(skips.join('\n'))+'</pre>');break;
  }
});
if(window.location.hash==='#photo')showPhotoCase();else start(demo,'内置样例',true);
