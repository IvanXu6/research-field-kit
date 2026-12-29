// A human-facing warning added after the PAWS-X probe, independent of ranking.
// Only quote two explicitly present name-like fragments, never infer the relation.
function swappedTerms(old,now){
  if(!old||!now||old===now)return null;
  // An English instruction can reorder common verbs or a setting key without swapping people.
  // Restrict the extra dialogue to quoted terms and capitalized single names.
  const words=s=>s.match(/(?<![A-Za-z0-9_.-])[A-Z][A-Za-z'-]{2,}(?![A-Za-z0-9_-]|\.[A-Za-z])|[「《“][^」》”\n]{1,13}[」》”]/g)||[];
  const a=words(old),b=words(now);
  const common=a.filter(k=>a.indexOf(k)===a.lastIndexOf(k)&&b.includes(k)&&b.indexOf(k)===b.lastIndexOf(k));
  for(let i=0;i<common.length-1;i++){
    if(b.indexOf(common[i])>b.indexOf(common[i+1]))return common.slice(i,i+2);
  }
  return null;
}
function orderWarning(ref,gap){
  return swappedTerms(ref.left?.text,gap?.left?.text)||swappedTerms(ref.right?.text,gap?.right?.text);
}
function changedMarks(old,now){
  if(!old||!now||old===now)return [null,null];
  const a=Array.from(old),b=Array.from(now);
  if(a.length>490||b.length>490)return [null,null];
  const tab=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
    tab[i][j]=a[i-1]===b[j-1]?tab[i-1][j-1]+1:Math.max(tab[i-1][j],tab[i][j-1]);
  }
  let i=a.length,j=b.length;
  const x=new Array(i).fill(true),y=new Array(j).fill(true);
  while(i&&j){
    if(a[i-1]===b[j-1]){x[--i]=false;y[--j]=false;}
    else if(tab[i-1][j]>=tab[i][j-1])i--;else j--;
  }
  for(const m of [x,y]){
    for(let z=1;z<m.length-1;z++)if(m[z-1]&&m[z+1])m[z]=true;
  }
  return [x,y];
}
function paragraph(b,mask,isBefore,doc,which){
  if(!b)return el('p','line empty',isBefore?'这里没有相邻的上文':'这里没有相邻的下文');
  const p=el('p','line'), full=b.text||b.raw;
  const seq=Array.from(full),start=isBefore?Math.max(seq.length-110,0):0,end=isBefore?seq.length:Math.min(seq.length,110);
  if(start>0)p.append('…');
  for(let i=start;i<end;){
    let j=i+1;while(j<end&&mask?.[j]===mask?.[i])j++;
    const s=seq.slice(i,j).join('');p.append(mask?.[i]?el('mark','',s):s);i=j;
  }
  if(end<seq.length)p.append('…');
  if(seq.length>110)p.append(btn('看全文','context-link',()=>viewRaw(doc,which,b.line,b.last)));
  return p;
}
function picture(it){
  if(!it.asset){
    const b=btn('','placeholder',assetDialog);
    b.append(icon('photo'),el('b','',F.base(it.ref.path)),el('span','','选一张本机图片预览，或只补链接'));
    return b;
  }
  const b=btn('','pic'+(it.generated?' demo-pic':''),()=>inspectPic(it.asset));
  b.append(img(it.asset),el('span','zoom',icon('zoom')));b.setAttribute('aria-label','放大查看 '+it.asset.name);return b;
}
function chapter(id,t,ln){
  const n=$(id),title=el('span','label',t||'正文');
  title.title=t||'正文';n.replaceChildren(title);
  if(ln)n.append(el('span','row-no',ln));
}
function spot(first,last){
  return first&&last&&first!==last?'第 '+first+'–'+last+' 行':first||last?'第 '+(first||last)+' 行':'';
}
function displayPath(it){return it.asset?P.bundlePath(S.now,it.asset,it.index):it.path;}
function sameNew(it){
  if(!it.asset)return S.now.seen.find(f=>f.path===it.path);
  return S.now.seen.find(f=>F.base(f.path).toLowerCase()===it.asset.name.toLowerCase());
}
function contextual(it,r){
  if(it.accepted)return {gap:it.accepted.gap,replace:it.accepted.replace,stop:''};
  if(it.skip)return {stop:'skipped'};
  if(r.status.stop==='present')return {gap:r.status.existing,replace:r.status.existing,stop:'present'};
  const candidate=sameNew(it);
  if(candidate&&it.edited&&!it.assured)return {stop:'sameNew',candidate};
  if(it.manual)return {gap:it.manual,stop:''};
  if(r.stop)return {stop:r.stop};
  const overlap=edits().find(p=>p.at===r.choice?.pos||p.asset&&it.asset&&P.identical(p.asset,it.asset));
  if(overlap)return {stop:'occupied'};
  return {gap:r.choice,stop:''};
}
const reasons={
  weak:['没有足够线索','还没找到前后两句都对得上的位置。','看看新稿是否还在讲这件事。可以自己选位置。'],
  tie:['有几处都像原来的位置','两处的文字太像，直接选第一处可能会放错。','打开候选位置，比较小标题和行号。'],
  oneSide:['原图旁边少了一段正文','这张图靠着标题、列表或另一张图，缺少一侧文字。','可以自己选在某一段之前或之后。'],
  noGap:['新稿里没有合适的空隙','没有找到两段相邻的正文。','请选一段的开头或结尾。'],
  split:['两句话搬到了不同的地方','原图前后的两句各有更像的去处。','先看新稿的段落顺序，自己选一个位置。'],
  repeatedImage:['同一张图出现了多次','旧稿里有几处用的是同一张图。','打开原稿，核对这一次是否真的需要补图。'],
  possiblyPresent:['新稿可能已经有这张图','找到一条相似的引用。先看看它指向哪张图。','只靠文件名、图注或上下文，无法确定两张图是否相同。'],
  sameNew:['这张图片可能已经用过','你选的名字也出现在新稿里。','查看原来的那一行，避免重复放图。'],
  present:['新稿已有这条引用','先确认图片还能打开。找不到图片时，可以给这一行换个文件。','原文写有同一路径。图片是否存在，需要你在本机核对。'],
  rewrite:['这一节换了整组插图','旧图和新图没有一条路径相同。','先比较两版整节的写法，避免把不同版本的图混在一起。'],
  changedMeaning:['新稿可能改了意思','相似的句子里，取消、停用或否定的说法有变化。','先读原文。即使位置很像，旧图也可能过时了。'],
  changedNumber:['句子里的数字变了','改过的数字可能让原图失效。','请对照图中的数字，再决定是否手动放回。'],
  changedOrder:['字差不多，顺序却变了','同样的字重新排列，可能改变了谁对谁做了什么。','请检查人物、方向和先后顺序。'],
  occupied:['这里已有另一张待补的图','同一位置或同一幅图已加入副本。','换一个位置，或跳过这张。'],
  skipped:['这张先不补','副本会保留新稿这一段的原样。','可以撤销跳过，继续比较。']
};
function selectable(it){return !(it.accepted||it.skip||it.precheck.stop==='present'||S.busy);}
function paint(){
  const it=current(),old=it.ref,r=result(it),ctx=contextual(it,r),ap=it.accepted;
  const error=ctx.stop,gate=reasons[error],pending=S.busy;
  
  const p=edits().length,size=S.items.length;
  const refusal=['weak','changedOrder','changedNumber','changedMeaning','split','tie'].includes(error);
  const suspect=ctx.candidate||r.status.suspects[0];
  const focus=suspect&&S.now.refs.find(f=>f.path===suspect.path);
  const near=ctx.gap||(!pending&&focus)||(!pending&&refusal&&r.top?.g)||null;
  const replace=!!ctx.replace;
  const moved=ctx.gap?.mode==='sentence';
  const found=!ap&&!!ctx.gap&&!error&&!pending;
  const fileMatch=!!it.asset;
  const swapTerms=found&&!ap&&!replace?orderWarning(old,ctx.gap):null;
  const changed=near&&((old.left?.text!==near.left?.text)||(old.right?.text!==near.right?.text));
  const hint=it.manual?'你选的位置':moved?'这两句已经合在同一段。':changed?'新稿改过字句。请核对事实、顺序和数字。':'两边的原句都在新稿里。';
  let title=found?'这张图，放回这两句之间？':gate?.[0]||'找回少掉的插图';
  let desc=gate?.[1]||hint;
  if(pending){title='正在新稿里找这两句话';desc='用本机模型比较旧图前后的意思。';}
  else if(ap){title=ap.replace?'图片路径已在副本里换好':'这张图已放进副本';desc='确认了 '+p+' 处。'+(size>p?'还可以继续查看其他图片，或先下载已确认的部分。':'预览后下载，原来的两份稿件都不会改变。');}
  else if(it.manual){title='放在你选的位置？';desc='核对新稿里的小标题和文字，确认图片还适用。';}
  else if(found&&S.demo===0){desc=globalThis.WITH_BGE?'标题换了，两句观鸟记录也都重写了。':'小节换了顺序，插图前后的两句话还在。';}
  else if(error==='present'&&(!replace||r.status.hits.length!==1))desc='这条路径已经出现在新稿里。请打开原文查看。';
  else if(error==='rewrite'&&r.status.wholesale){const h=r.status.wholesale;desc='「'+cut(h.title,40)+'」里原来有 '+h.before+' 张图，现在有另 '+h.after+' 张。';}
  else if(error==='tie'&&r.scored.length>=2)desc='第 '+r.scored[0].g.line+' 行和第 '+r.scored[1].g.line+' 行附近都很相似。请看小标题再选。';
  if(found&&!it.manual&&!changed)desc='原来的两句话都在。若上次有意删图，可以选“'+(size>1?'跳过':'暂不补')+'”。';
  if(error==='present'&&r.status.hits.length>1)desc='新稿里已有 '+r.status.hits.length+' 处相同路径。打开原文核对每一次引用。';
  if(it.modelError&&!ap&&!it.skip&&!it.manual)desc=it.modelError;
  if(swapTerms){title='两个名称交换了顺序';desc=swapTerms[0]+' 与 '+swapTerms[1]+' 在两版里先后相反。请核对图里描述的关系。';}
  text('title',title);text('desc',desc);text('state',title+' '+desc);
  text('docName',S.entry.newName);$('docName').title=S.entry.newName;show('demoBadge',S.isDemo);
  text('docMeta',size===1?'旧稿 1 张图':'旧稿 '+size+' 处插图');
  const allowAI=globalThis.WITH_BGE&&selectable(it)&&!it.manual&&!it.precheck.stop;
  $('lex').parentNode.hidden=!(pending||allowAI);
  $('lex').setAttribute('aria-pressed',String(it.mode==='B'&&!pending));
  $('sem').setAttribute('aria-pressed',String(it.mode==='C'||pending));
  $('sem').disabled=pending;text('semText',pending?'查找中…':'按意思找');
  show('route',size>1);text('counter',(S.i+1)+' / '+size+'　'+F.base(old.path));
  $('prev').disabled=S.i===0;$('next').disabled=S.i===size-1;
  text('progress','已选 '+p+' 处');
  chapter('oldChapter',old.title,spot(old.line));chapter('newChapter',near?.title||'待确认',near?.mode?spot(near.fromLine,near.toLine):spot(near?.line));
  const a=changedMarks(old.left?.text,near?.left?.text),b=changedMarks(old.right?.text,near?.right?.text);
  const left=$('oldContent'),right=$('newContent');
  left.replaceChildren(paragraph(old.left,a[0],true,S.old,'旧稿'),picture(it),paragraph(old.right,b[0],false,S.old,'旧稿'));
  right.replaceChildren();
  if(near)right.append(paragraph(near.left,a[1],true,S.now,'新稿'));
  if(pending){
    const meter=el('progress');meter.id='loadMeter';meter.max=Math.max(1,S.total);meter.value=S.loaded;meter.setAttribute('aria-label','本机查找进度');
    const msg=el('p','slot-info',S.loaded?'正在比较附近的句子 · '+S.loaded+' / '+S.total:'正在载入本地中文模型…');msg.id='loadText';
    right.append(el('div','slot neutral',el('div','group',icon('spinner'),el('strong','','按意思寻找')),meter,msg,btn('改用文字匹配','quiet',()=>{stopModel();paint();})));
  }else if(found||ap){
    const small=it.asset?img(it.asset,'thumb'+(it.generated?' demo':'')):el('span','insert-icon',icon('photo'));
    const ribbon=el('div','slot'+(ap?' accepted':''));
    const target=ap?.replace?'只换这一行的图片':ap?'已加入副本':it.manual?'你选的插图位置':'可以放在这里';
    ribbon.append(el('div','slot-head',small,el('div','slot-label',el('strong','',target),el('span','label-file',it.asset?.name||it.path))));
    let why=ap?'预览里会显示实际写入的图片路径。':
      it.manual?'手动选择 · '+spot(it.manual.fromLine,it.manual.toLine):
      (it.mode==='C'?'前后两句意思相近':'前后两段文字相似')+(moved?'，放图后会分成两段。':changed?'，请看标记的改动。':'，顺序与旧稿一致。');
    if(!changed&&!it.manual&&!ap)why='前后两句话完全相同。是否仍要用这张图，由你决定。';
    if(swapTerms){ribbon.classList.add('warn');ribbon.querySelector('strong').textContent='核对关系再放图';why='位置相似，原图表达的关系可能已经变了。';}
    ribbon.append(el('p','slot-info',why));

    right.append(ribbon);
  }else{
    const good=error==='present'||it.skip;
    const rBox=el('div','slot '+(good?'neutral':'warn'));
    let subtitle=error==='present'?(suspect?.line?'第 '+suspect.line+' 行已有引用':'已有同一路径'):error==='weak'&&it.mode==='B'?(allowAI?'可以试试按意思找':'请核对原文或手选位置'):error==='skipped'?'已跳过':error==='tie'?'请比较两个位置':refusal?'这处只供对照':'先别加第二张';
    if(error==='oneSide'||error==='noGap'||error==='repeatedImage'||error==='occupied')subtitle='需要自己选位置';
    rBox.append(el('strong','',subtitle));
    if(suspect?.path)rBox.append(el('div','hint-path',cut(suspect.path,110)));
    rBox.append(el('div','slot-info',gate?.[2]||'没有可靠位置。'));
    if(suspect?.line)rBox.append(btn('看新稿原文','quiet',()=>viewRaw(S.now,'新稿',suspect.line),'expand'));

    right.append(rBox);
  }
  if(near)right.append(paragraph(near.right,b[1],false,S.now,'新稿'));
  $('sourceOld').onclick=()=>viewRaw(S.old,S.entry.oldName,old.line);
  $('sourceNow').onclick=()=>viewRaw(S.now,S.entry.newName,near?.fromLine||near?.line||suspect?.line||1,near?.toLine||near?.line||suspect?.line||1);
  text('targetName',it.asset?.name||it.path);
  $('asset').title='旧稿引用 '+old.path+'。选择图片或修改路径';
  $('asset').disabled=Boolean(ap||pending||it.skip||(error==='present'&&!replace));
  text('fileHint',fileMatch?(it.proof||'图片随副本打包'):error==='present'?'文件未核对':it.edited?'沿用这条路径':'只补链接，可选图片');
  show('undo',!!ap||it.skip);
  show('manual',!!(selectable(it)&&S.now.manual.length));
  label('manual',found?'另选位置':error==='tie'?'比较位置':'手选位置');
  const canReplace=replace&&!ap&&error==='present'&&r.status.hits.length===1;
  const replacedPath=canReplace&&displayPath(it)!==ctx.replace.path;
  const hasNext=S.items.some(x=>x!==it&&!x.accepted&&!x.skip&&x.precheck.stop!=='present');
  const step=canReplace?'replace':found?'confirm':(ap||it.skip)?(hasNext?'continue':p?'preview':''):error==='weak'&&it.mode==='B'&&allowAI?'ask':'';
  const actions={replace:replacedPath?['确认换图','check',confirmChange]:['更换图片','photo',assetDialog],confirm:[swapTerms?'核对后放图':'放在这里','check',confirmChange],continue:['下一张','right',advance],preview:['预览与下载','right',preview],ask:['按意思找','spark',useSemantic]};
  show('put',!!step&&!pending);
  if(step){const [word,ic,go]=actions[step];label('put',word,ic);$('put').onclick=go;}
  const permitSkip=selectable(it)&&(size>1||!['tie','oneSide','weak','noGap'].includes(error));
  show('skip',permitSkip);
  $('skip').textContent=size>1?'跳过':'暂不补';
  $('progressFileButton').disabled=pending;
  $('preview').disabled=p===0;show('preview',!!p&&step!=='preview');
  text('previewText','预览副本 · '+p+' 处');
  const note=(!ap&&!it.skip&&!pending&&it.generated&&S.demo===0?'示例图原名“潮位记录.png”，现在选的是“北滩清晨.png”。':'');
  text('footNote',note);show('footNote',!!note);
}
