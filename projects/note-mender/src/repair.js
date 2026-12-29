function assetDialog(){
  const it=current(),present=it.precheck.stop==='present';
  if(it.accepted||it.skip||S.busy)return;
  open(present?'更换这一行的图片':'图片与文件路径');
  const id=modalId;
  let selected=it.asset,temp=null,proof=it.proof||'',version=0,busy=false,warn=false;
  const acceptedExt='.jpg,.jpeg,.png,.gif,.webp,.avif,.bmp';
  const filePanel=el('div','asset-card'),preview=el('div'),check=el('details'),proofText=el('p','sub',proof);
  const edit=el('input');edit.type='text';edit.id='pathInput';edit.value=it.path;edit.autocomplete='off';edit.spellcheck=false;
  const linkPanel=el('label','',el('strong','','只补链接 · 从新稿所在目录算起'),edit);
  const refText=el('div','notice filename');
  const checkbox=el('input');checkbox.type='checkbox';checkbox.id='acceptDifferent';
  const consent=el('label','risk',checkbox,' 我已看过两张图，仍选用新图');
  const setter=btn('使用这张图','solid',save);setter.id='saveAsset';
  const upload=fileInput(acceptedExt,incoming),compare=fileInput(acceptedExt,compareWith);
  upload.id='imageFile';compare.id='proofFile';
  let comparing=false;
  function spell(){
    try{
      const path=selected?P.bundlePath(S.now,selected,it.index):edit.value;
      refText.textContent=P.link(present&&it.precheck.existing?it.precheck.existing:it.ref,path);
    }catch(e){refText.textContent=e.message;}
  }
  function update(){
    const has=!!selected;
    setter.disabled=busy||comparing||warn&&!checkbox.checked;
    setter.textContent=has?'使用这张图':'使用这条路径';
    linkPanel.hidden=has;filePanel.hidden=!has;check.hidden=!has;
    consent.hidden=!warn;
    preview.replaceChildren(btn(has?'另选一张图':'选择本机图片','outline',()=>upload.click(),'photo'));
    if(has){
      preview.append(btn('改成只补链接','quiet',()=>{
        version++;if(temp)revoke(temp);temp=null;selected=null;proof='';warn=false;comparing=false;busy=false;
        update();edit.focus();
      }));
      filePanel.replaceChildren(img(selected,'asset-preview'),el('div','',el('strong','',selected.name),el('p','sub',selected.width+' × '+selected.height+' 像素 · '+(selected.bytes.length/1024).toFixed(1)+' KB'),el('p','sub','新图按原文件内容打包，图片里的拍摄信息也会保留。')));
    }
    proofText.textContent=proof;proofText.className=warn?'risk':'sub';
    spell();
  }
  preview.className='group';
  async function incoming(file){
    const n=++version;busy=true;comparing=false;update();alertBox('正在本机打开图片…',true);
    try{
      const value=await P.readImage(file);
      if(id!==modalId||version!==n){revoke(value);return;}
      if(temp)revoke(temp);
      temp=selected=value;proof='';warn=false;checkbox.checked=false;alertBox('');
    }catch(e){if(id===modalId&&version===n)alertBox(e.message);}
    finally{if(id===modalId&&version===n){busy=false;update();}}
  }
  async function compareWith(file){
    const n=++version,value=selected;if(!value||busy)return;
    comparing=true;update();
    try{
      const other=await P.readImage(file),equal=P.identical(value,other);revoke(other);
      if(id!==modalId||version!==n)return;
      warn=!equal;proof=equal?'两份图片逐字节相同':'两份文件不同，可能重新压缩过。请看图确认。';checkbox.checked=false;
      proofText.textContent=proof;check.open=true;alertBox('');
    }catch(e){if(id===modalId&&version===n)alertBox(e.message);}
    finally{if(id===modalId&&version===n){comparing=false;update();}}
  }
  function save(){
    if(busy||comparing||warn&&!checkbox.checked)return;
    try{
      const nextPath=selected?it.path:F.cleanPath(edit.value.trim(),false);
      if(!selected){
        P.link(present&&it.precheck.existing?it.precheck.existing:it.ref,nextPath);
        if(present&&nextPath===it.ref.path)throw Error('这条路径和原来一样。需要换图时，选图片文件或填新路径。');
        if(present&&S.now.seen.some(f=>f.path===nextPath))throw Error('新稿已经写过这条路径，请先核对对应图片。');
      }
      if(it.asset!==selected){revoke(it.asset);it.generated=false;}
      it.asset=selected;it.path=nextPath;it.proof=proof;it.edited=true;it.assured=false;temp=null;
      close();paint();toast(selected?'图片已选好，确认后随副本打包':'已更新这条路径');
    }catch(e){alertBox(e.message);}
  }
  edit.oninput=spell;checkbox.onchange=update;
  dropPending=()=>{if(temp)revoke(temp);version++;};
  check.append(el('summary','','改过名字？对比旧图'),el('p','sub','再选旧稿里那张图片，逐字节比较两份文件。换过格式或压缩后，字节可能不同。'),el('div','group',btn('选旧图核对','outline',()=>compare.click())),proofText);
  body.append(el('p','sub','旧稿写的是 '+it.ref.path+'。文稿本身只有链接，选择图片后才能看到内容。'),upload,compare,preview,filePanel,check,consent,linkPanel,el('p','sub','副本中的这一行'),refText);
  foot.append(btn('取消','outline',close),setter);
  body.ondragover=e=>{e.preventDefault();};body.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length===1)incoming(e.dataTransfer.files[0]);};
  const endDrop=dropPending;dropPending=()=>{body.ondragover=body.ondrop=null;endDrop();};
  update();
}
function manualDialog(){
  const it=current(),r=result(it);
  if(!selectable(it)||!S.now.manual.length)return;
  open('在新稿里选位置',true);
  const banned=new Set(edits().map(p=>p.at));
  const q=el('input');q.type='search';q.id='positionQuery';q.setAttribute('aria-label','搜索标题、内容或行号');q.placeholder='按标题、句子或行号找';
  const found=el('div','choices'),seen=new Set();
  const order=[];
  const nextSlot=g=>{if(g&&!seen.has(g.key)){seen.add(g.key);order.push(g);}};
  nextSlot(it.manual);r.scored.slice(0,3).forEach(v=>nextSlot(v.g));
  S.now.manual.forEach(nextSlot);
  const duplicates=r.status.suspects.length>0||sameNew(it)||it.precheck.stop==='repeatedImage'||edits().some(x=>x.asset&&it.asset&&P.identical(x.asset,it.asset));
  const note=duplicates?'新稿可能已有相同的图。只有确定还缺一处，才在下面另选位置。':'选择后先回到两版对照，确认后才会写进副本。';
  body.append(el('p',duplicates?'risk':'sub',note),el('div','search',q),found);
  function choose(g){
    const take=()=>{it.manual=g;it.assured=!!duplicates;close();paint();toast('位置已选，等待你确认');};
    if(duplicates)question('再放一处？','新稿还有别的图片引用。请确认这两处都需要保留。','我确认需要两处',take,manualDialog);
    else take();
  }
  function populate(){
    found.replaceChildren();
    const query=q.value.trim().toLowerCase();
    const filtered=order.filter(g=>!query||[g.title,g.trail,g.left?.text,g.right?.text,String(g.toLine),String(g.fromLine)].some(t=>t?.toLowerCase().includes(query)));
    if(!filtered.length){found.append(el('p','sub','没有匹配的位置。试试行号或更短的词。'));return;}
    let n=0;
    function page(){
      const limit=Math.min(filtered.length,n+40);
      for(;n<limit;n++){
        const g=filtered[n],taken=banned.has(g.pos),pick=it.manual||r.choice;
        const b=btn('','option'+(pick?.key===g.key?' selected':''),()=>choose(g));
        b.dataset.key=g.key;
        const where=g.mode==='sentence'?'句间':g.mode==='before'?'段落之前':g.mode==='after'?'段落之后':'段落之间';
        b.append(el('span','opt-label',[g.title||'正文',spot(g.fromLine,g.toLine),where,taken?'已经有图':null].filter(Boolean).join(' · ')),
          el('span','opt-pair',cut(g.left?.text||'',86,true),el('span','opt-tag','放图'),cut(g.right?.text||'',86)));
        b.disabled=taken;found.append(b);
      }
      if(n<filtered.length){
        const more=btn('再看一些位置','outline',()=>{more.remove();page();});found.append(more);
      }
    }
    page();
  }
  q.oninput=populate;populate();foot.append(btn('返回','outline',close));
  if(it.manual)foot.append(btn('回到原建议','quiet',()=>{it.manual=null;it.assured=false;close();paint();}));
}
function confirmChange(reviewed=false){
  const it=current(),r=result(it),ctx=contextual(it,r);
  if(!ctx.gap||it.skip||S.busy||it.accepted)return;
  if(ctx.stop&&!ctx.replace)return;
  const terms=ctx.replace?null:orderWarning(it.ref,ctx.gap);
  if(terms&&reviewed!==true){
    question('原图里的关系还成立吗？',terms[0]+' 和 '+terms[1]+' 在新旧两句里的顺序变了。请先看清谁指向谁。','核对过，放入副本',()=>confirmChange(true));
    return;
  }
  try{
    const p=displayPath(it),ref=ctx.replace||it.ref;
    if(ctx.replace&&p===ref.path){assetDialog();return;}
    const tag=P.link(ref,p);
    if(!ctx.replace&&!it.assured&&S.now.seen.some(f=>f.path===p))throw Error('这条路径在新稿里已经用过，请先核对。');
    const notes={origin:it.ref,asset:it.asset,gap:ctx.gap,replace:ctx.replace||null,index:it.index,
      forced:!!it.manual,warning:r.stop||''};
    const patch=ctx.replace?F.replacePatch(S.now,ctx.replace,tag,notes):F.buildPatch(S.now,ctx.gap,tag,notes);
    const existing=edits();
    if(existing.some(x=>x.asset&&patch.asset&&P.identical(x.asset,patch.asset))&&!it.assured)throw Error('这张图在副本里已用过。请手选位置核对，或先跳过。');
    P.verified(S.now,[...existing,patch]);
    it.accepted=patch;S.version++;paint();toast(ctx.replace?'已在副本里换图':'已加入副本，还可以撤销');$('put').focus({preventScroll:true});
  }catch(e){toast(e.message);}
}
function undo(){
  const it=current();if(!it.accepted&&!it.skip)return;
  if(it.accepted)S.version++;
  it.accepted=null;it.skip=false;paint();toast('已撤销，这张图可以重新选择');
}
function skip(){
  const it=current();if(!selectable(it))return;
  it.skip=true;paint();toast('这张图先不补，仍可以撤销');
}
function advance(){
  for(let delta=1;delta<S.items.length;delta++){
    const i=(S.i+delta)%S.items.length,item=S.items[i];
    if(!item.accepted&&!item.skip&&item.precheck.stop!=='present'){select(i);return;}
  }
  if(edits().length)preview();
}
function preview(){
  const patches=edits().sort((a,b)=>a.at-b.at);
  if(!patches.length)return;
  let raw;
  try{raw=P.verified(S.now,patches);}catch(e){toast(e.message);return;}
  open('预览补图副本',true);
  const n=patches.filter(p=>p.asset).length,count=patches.length-n;
  const summary=el('p','',n?'ZIP 里有一份新稿和 '+n+' 张你选的图。':'下载一份新的 Markdown 文稿。');
  body.append(summary);
  if(count||S.now.seen.length){
    const note=[count?'有 '+count+' 处只补了路径。':'',S.now.seen.length?'新稿中原有的其他附件不会随包复制。':'','请把副本放在新稿旁边，核对原有相对路径。'].join('');
    body.append(el('div','notice warn',note));
  }
  const info=el('p','sub','保存方式 · '+(n?'ZIP 压缩包':'Markdown 副本')+' · '+patches.length+' 处改动');
  body.append(info);
  for(const p of patches){
    const title=(p.gap.title||'正文')+' · '+spot(p.gap.fromLine||p.gap.line,p.gap.toLine||p.gap.line);
    const description=p.replace?'换图':p.forced?'手动选位':'插图';
    const box=el('div','preview-line',el('strong','',title+' · '+description));
    if(p.gap.left)box.append(el('p','',cut(p.gap.left.text,130,true)));
    if(p.replace)box.append(el('del','',p.replace.raw));
    box.append(el('code','',p.tag));
    if(p.gap.right)box.append(el('p','',cut(p.gap.right.text,130)));
    box.append(btn('返回这张图','quiet',()=>{close();select(p.index);},'left'));
    body.append(box);
  }
  const more=el('details','',el('summary','','看完整 Markdown'));
  more.ontoggle=()=>{if(more.open&&!more.querySelector('pre'))more.append(el('pre','source',raw));};
  body.append(more);
  const save=btn(n?'下载 ZIP':'下载 Markdown','solid',()=>{
    try{
      const out=P.output(S.now,patches,S.entry.newName,[S.entry.oldName,S.entry.newName]);
      P.download(out);S.exported=S.version;
      alertBox('已发起下载 · '+out.name+(n?'。解压后从 .md 文件打开。':'。请查看浏览器的下载记录。'),true);
    }catch(e){alertBox(e.message);}
  },'download');
  save.id='download';
  foot.append(btn('返回对照','outline',close),save);
}
$('import').onclick=importDialog;$('help').onclick=info;$('examples').onclick=examples;
$('asset').onclick=assetDialog;$('manual').onclick=manualDialog;
$('undo').onclick=undo;$('skip').onclick=skip;$('preview').onclick=preview;
$('next').onclick=()=>select(S.i+1);$('prev').onclick=()=>select(S.i-1);
$('chooseRef').onclick=refList;
$('sem').onclick=useSemantic;
$('lex').onclick=()=>{stopModel();current().mode='B';current().modelError='';paint();};
window.addEventListener('beforeunload',e=>{
  if(S&&!S.isDemo&&edits().length&&S.version!==S.exported){e.preventDefault();e.returnValue='';}
});
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>e.preventDefault());
startDemo(0);
})();
