(function(){
'use strict';
if (!window.Figure) {
  const page=document.createElement('main');
  page.className='wrap site';
  const heading=document.createElement('h1');
  heading.textContent='先准备 Markdown 解析器';
  const text=document.createElement('p');
  text.textContent='请在 note-mender 文件夹中运行下面的命令，完成后刷新本页。';
  const en=document.createElement('p');
  en.lang='en';
  en.textContent='Run this in the note-mender directory with Node.js 20.19+ and npm 9+, then reload this page.';
  const code=document.createElement('pre');
  code.style.whiteSpace='pre-wrap';
  code.textContent='npm ci --ignore-scripts --no-audit --no-fund';
  const back=document.createElement('a');
  back.href='index.html';
  back.textContent='返回文稿对照 · Compare notes offline';
  page.append(heading,text,en,code,back);
  document.body.replaceChildren(page);
  return;
}
const F=window.Figure,P=window.Portable,M=window.LocalBGE,D=window.Demos;
const $=id=>document.getElementById(id);
const icons={
  page:'M6 3h8l5 5v13H5V3h1 M13 3v6h6 M9 13h6 M9 17h5',
  folder:'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v3 M3 6v13a1 1 0 0 0 1 1h14a2 2 0 0 0 2-1.5l2-8H7l-3 9',
  down:'m6 9 6 6 6-6',up:'m6 15 6-6 6 6',left:'M20 12H4m7 7-7-7 7-7',right:'M4 12h16m-7-7 7 7-7 7',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 2.83c-.8.28-1 .67-1 1.67 M12 17h.01',
  lock:'M7 10V7a5 5 0 0 1 10 0v3 M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2 M12 14v3',
  photo:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2 M3 17l5-5 6 6 3-3 4 4 M16 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  close:'M6 6l12 12M18 6 6 18',check:'m4 12 5 5L20 6',text:'M3 4h12M9 4v14M6 18h6 M14 10h7m-3.5 0v9',
  spark:'m10 3 2.6 7.4L20 13l-7.4 2.6L10 23l-2.6-7.4L0 13l7.4-2.6Z M19 1v6m-3-3h6',
  expand:'M4 9V4h5M15 4h5v5m0 6v5h-5M9 20H4v-5',
  pencil:'m14 6 4 4M4 20l4-1 12-12a2 2 0 0 0-4-4L4 15Z',
  undo:'M9 5 3 11l6 6 M3 11h12a6 6 0 0 1 6 6v2',
  eye:'M2 12c5-10 15-10 20 0-5 10-15 10-20 0 M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',swap:'M4 7h16l-4-4m4 14H4l4 4',
  spinner:'M21 12a9 9 0 1 1-9-9',plus:'M4 12h16M12 4v16',file:'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5',
  zoom:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6M7 10h6m-3-3v6'
};
function icon(name){
  const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  s.setAttribute('class','ico'+(name==='spinner'?' spin':''));s.setAttribute('aria-hidden','true');
  s.setAttribute('viewBox','0 0 24 24');p.setAttribute('d',icons[name]||'');s.append(p);return s;
}
for(const e of document.querySelectorAll('[data-icon]'))e.append(icon(e.dataset.icon));
function el(tag,c='',...children){
  const x=document.createElement(tag);if(c)x.className=c;
  for(const child of children)if(child!=null)x.append(child);return x;
}
function btn(label,style,action,symbol){
  const b=el('button',style,symbol?icon(symbol):null,label);b.type='button';b.onclick=action;return b;
}
function show(id,condition){$(id).hidden=!condition;}
function text(id,s){$(id).textContent=s;}
function label(id,s,ic){$(id).replaceChildren(s,...(ic?[icon(ic)]:[]));}
function img(asset,cl=''){
  const im=el('img',cl);im.alt=asset.name;im.src=asset.url;return im;
}
const cut=(v,k=48,back=false)=>v.length>k?(back?'…'+v.slice(-k):v.slice(0,k)+'…'):v;
const dialog=$('modal'),body=$('dialogBody'),foot=$('dialogFoot');
let S=null,toastTimer=0,jobId=0,dropPending=null,modalId=0;
function toast(s){
  text('snack',s);show('snack',true);clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>show('snack',false),3150);
}
function alertBox(s,ok=false){
  $('dialogStatus').className=ok?'ok':'';text('dialogStatus',s);show('dialogStatus',!!s);
}
function cleanDialog(){
  if(dropPending){dropPending();dropPending=null;}
  modalId++;alertBox('');body.replaceChildren();foot.replaceChildren();
}
function open(title,wide=false){
  cleanDialog();text('dialogTitle',title);
  dialog.className=wide?'wide':'';
  if(!dialog.open)dialog.showModal();
  body.scrollTop=0;$('close').focus({preventScroll:true});
}
function close(){if(dialog.open)dialog.close();cleanDialog();}
$('close').onclick=close;
dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
function fileInput(accept,change){
  const f=el('input');f.type='file';f.accept=accept;f.hidden=true;
  f.onchange=()=>{if(f.files[0])change(f.files[0]);f.value='';};
  return f;
}
function question(title,what,yes,act,back=close){
  open(title);body.append(el('p','',what));
  foot.append(btn('返回','outline',back),btn(yes,'solid',()=>{close();act();}));
}
function info(){
  open('怎么用图归原处');
  body.append(el('p','','把有图的旧稿和需要补图的新稿放在一起。它会在新稿里找旧图旁边的两句话。你选中位置后，才会生成可下载的副本。'),
    el('h3','','什么时候换成按意思找'),
    el('p','','原来的词还在，先按文字找。句子重写了，可以试试本机中文模型。相似的句子也可能说反了事情，先读上下文再放图。'),
    el('h3','','能读什么'),
    el('p','','支持 UTF-8 的 .md、.markdown、.txt。图片须单独占一行，写成 ![说明](图/照片.png) 或 ![[照片.png|400]]。行内图、网页图、列表、表格、代码和复杂嵌套不作补图目标。'),
    el('h3','','怎样带走图片'),
    el('p','','选中手边的图片，会把它连同副本打成 ZIP。只补链接时，请把副本放在原新稿旁边，沿用相对路径。已有的其他图不在压缩包内。'),
    el('div','notice','只在此标签页处理。不读取图片所在目录，不把文稿发到网上，也不自动保存历史。中途离开时可以点“处理进度”保存。'));
  const more=el('details','',el('summary','','模型与范围'),el('p','sub','普通版按文字找。可按 THIRD_PARTY.md 在本地安装模型。按意思找使用 BGE-small-zh-v1.5 量化版和 ONNX Runtime Web，放在同目录的 assets/bge-zh.js。首次点开时载入本机文件。每侧最多看靠近位置的 126 个字符。模型只用于找位置，不读图。'));
  body.append(more);
  foot.append(btn('打开我的稿件','solid',importDialog,'folder'));
}
function switchIfSafe(load){
  if(S&&(S.items.some(x=>x.accepted)||(!S.isDemo&&S.items.some(x=>x.asset||x.manual||x.skip||x.edited)))){
    question('切换稿件？','换稿会清空这次的选择，已经下载的副本不受影响。','切换稿件',load);return;
  }
  load();
}
function importDialog(){
  open('打开两份稿件',true);
  const uid=modalId,ctl=[];
  body.append(el('p','','拖入文件，或直接粘贴文字。旧稿里要有一行本地图片引用。'));
  let version=0;
  const pair=fileInput('.json',async file=>{
    const rev=++version;
    try{
      if(file.size>14*1024*1024)throw Error('这份对照文件超过 14 MiB。');
      const blob=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
      if(blob?.schema!=='note-mender/pair/1')throw Error('请选从留哪份下载的 note-pair.json。');
      const sources=[blob.old,blob.now];
      if(!sources.every(x=>x&&typeof x.raw==='string'&&x.raw.trim()&&x.raw.length<=1300000&&!x.raw.includes('\0')&&safeName(x.name)))throw Error('两份稿件不完整或文件名无效。原来的输入保留不变。');
      if(modalId!==uid||rev!==version)return;
      sources.forEach((x,i)=>ctl[i].set({name:x.name,raw:x.raw}));
      alertBox('两份稿件已填好。确认左右顺序，再点“查找插图”。',true);
    }catch(e){if(modalId===uid&&rev===version)alertBox(e instanceof SyntaxError?'对照文件读不完整。':e.message);}
  });
  pair.id='pairFile';
  const loadPair=btn('读取两版对照文件','outline',()=>pair.click(),'folder');
  loadPair.id='pairLoad';body.append(el('div','group',loadPair,pair,el('small','','来自留哪份的 note-pair.json')));
  const columns=el('div','drop-grid');
  for(let i=0;i<2;i++){
    const card=el('div','dropbox'),area=el('textarea'),name=el('small','','支持 .md、.markdown 和 .txt');
    const data={source:null,rev:0};
    const title=i?'新稿':'有图的旧稿';
    area.setAttribute('aria-label',title+'文字');area.id=i?'nowText':'oldText';
    area.placeholder=i?'粘贴你想保留的新稿…':'原来的上文\n\n![图名](图/照片.png)\n\n原来的下文';
    area.spellcheck=false;
    area.oninput=()=>{version++;data.source=null;data.rev++;name.textContent=area.value?'已粘贴或编辑文字':'也可把文件拖到这里';};
    async function incoming(file){
      version++;const v=++data.rev;
      try{
        const src=await P.readText(file);
        if(modalId!==uid||v!==data.rev)return;
        data.source=src;area.value=src.raw;name.textContent=src.name;alertBox('');
      }catch(e){if(modalId===uid&&v===data.rev)alertBox(e.message);}
    }
    const picker=fileInput('.md,.markdown,.txt',incoming);
    picker.id=i?'newFile':'oldFile';
    card.append(el('div','group',el('strong','',title),btn('选文件','outline',()=>picker.click(),'folder')),name,area,picker);
    card.ondragover=e=>{e.preventDefault();card.classList.add('drag');};
    card.ondragleave=()=>card.classList.remove('drag');
    card.ondrop=e=>{e.preventDefault();card.classList.remove('drag');if(e.dataTransfer.files.length===1)incoming(e.dataTransfer.files[0]);else alertBox('请在每一边分别放入一个文稿。');};
    columns.append(card);
    ctl.push({get:()=>data.source||{name:'',raw:area.value},set:x=>{data.rev++;data.source=x;area.value=x.raw;name.textContent=x.name||'已粘贴文字';}});
  }
  const swap=btn('交换两边','quiet left',()=>{const a=ctl[0].get();ctl[0].set(ctl[1].get());ctl[1].set(a);},'swap');
  const begin=btn('查找插图','solid',()=>{
    const [a,b]=ctl.map(c=>c.get());
    if(!a.raw.trim()||!b.raw.trim()){alertBox('请在左右两边各放一份文稿。');return;}
    try{
      const old=F.parse(a.raw),now=F.parse(b.raw);
      if(!old.refs.length){
        alertBox('旧稿里没找到可补的图。请检查顺序，或把本地图片写成独立一行，例如 ![说明](图/照片.png)。');return;
      }
      if(old.refs.length>300)throw Error('旧稿有 300 多条插图，请先截取要补图的一章。');
      const entry={oldName:a.name||'旧稿.md',newName:b.name||'新稿.md'};
      switchIfSafe(()=>{close();start(old,now,entry,-1);});
    }catch(e){alertBox(e.message);}
  });begin.id='startFinding';
  body.append(columns,el('p','sub','每份最多 4 MB，使用 UTF-8 编码。图片文件到下一步再选。'));
  body.append(loaderButton());
  foot.append(swap,btn('取消','outline',close),begin);
}
function examples(){
  open('选择一个例子');
  const box=el('div','choices');
  D.list.forEach((d,i)=>{
    const b=btn('','option'+(S.demo===i?' selected':''),()=>switchIfSafe(()=>{close();startDemo(i);}));
    b.append(el('strong','',d.title),el('p','',d.hint));b.dataset.example=i;box.append(b);
  });body.append(box);
}
function viewRaw(doc,title,line,to=line){
  open(title,true);
  const anchor=el('div','source');anchor.tabIndex=0;
  const limit=doc.rows.length>1000,lo=limit?Math.max(0,line-80):0,hi=limit?Math.min(doc.rows.length,line+80):doc.rows.length;
  if(limit)body.append(el('p','sub','文稿较长，先看附近的第 '+(lo+1)+' 到 '+hi+' 行。'));
  for(let i=lo;i<hi;i++){
    const row=el('div','src-line'+(i+1>=line&&i+1<=to?' focused':''),el('b','',String(i+1)),el('span','',doc.rows[i].raw||' '));anchor.append(row);
  }
  body.append(anchor);anchor.querySelector('.focused')?.scrollIntoView({block:'center'});
  foot.append(btn('回到对照','solid',close));
}
function inspectPic(asset){
  open('查看图片',true);body.append(img(asset,'big-pic'),el('p','sub',asset.name+' · '+asset.width+' × '+asset.height+' 像素'));foot.append(btn('回到对照','outline',close));
}
const current=()=>S.items[S.i],edits=()=>S.items.filter(x=>x.accepted).map(x=>x.accepted);
const revoke=asset=>{if(asset?.url)URL.revokeObjectURL(asset.url);};
function stopModel(){jobId++;if(S?.busy){M.close();S.busy=false;}}
function start(old,now,entry,demo){
  stopModel();
  if(S)S.items.forEach(it=>revoke(it.asset));
  const items=old.refs.map((ref,index)=>({
    ref,index,path:ref.path,mode:'B',asset:null,skip:false,manual:null,accepted:null,edited:false,proof:'',
    precheck:F.check(old,now,ref)
  }));
  const i=items.findIndex(x=>x.precheck.stop!=='present');
  S={old,now,entry,items,i:Math.max(i,0),busy:false,isDemo:demo>=0,demo,job:null,embeds:new Map(),version:0,exported:0};
  if(entry.picture&&demo>=0){
    const session=S,initial=items[0];
    D.art().then(P.readImage).then(asset=>{
      if(S!==session||initial.edited||initial.accepted){revoke(asset);return;}
      initial.asset=asset;initial.generated=true;
      if(current()===initial)paint();
    }).catch(()=>{if(S===session)toast('示例图未载入，仍可查看链接。');});
  }
  paint();if(globalThis.WITH_BGE&&entry.semantic&&demo>=0)useSemantic();
  window.scrollTo({top:0,behavior:'instant'});
}
function startDemo(i){const d=D.list[i];start(F.parse(d.old),F.parse(d.now),d,i);}
function prepare(it){
  if(S.job?.it!==it)S.job={it,input:F.prepare(S.old,S.now,it.ref)};
  return S.job.input;
}
function result(it){
  if(it.mode==='C'&&it.semantic)return it.semantic;
  if(!it.textual)it.textual=F.rank(prepare(it),'B');
  return it.textual;
}
async function useSemantic(){
  if(!globalThis.WITH_BGE){toast('当前使用文字匹配。安装可选模型后可按意思查找。');return;}
  const s=S,it=current();
  if(it.accepted||it.manual||it.skip||s.busy)return;
  if(it.semantic){it.mode='C';paint();return;}
  const p=prepare(it),left=p.texts.filter(t=>!s.embeds.has(t));
  if(p.texts.length>600){toast('本节太长。按意思找一次最多比较 600 段，请先截取章节。');return;}
  const id=++jobId;s.busy=true;s.loaded=0;s.total=left.length;it.modelError='';paint();
  try{
    if(left.length){
      const vecs=await M.embed(left,(k,n)=>{
        if(s!==S||id!==jobId)return;
        s.loaded=k;
        if($('loadMeter')){$('loadMeter').value=k;text('loadText','正在比较附近的句子 · '+k+' / '+n);}
      });
      if(s!==S||id!==jobId)return;
      left.forEach((t,i)=>s.embeds.set(t,vecs[i]));
    }
    it.semantic=F.rank(p,'C',s.embeds);it.mode='C';s.busy=false;paint();
  }catch(e){
    if(s!==S||id!==jobId)return;
    s.busy=false;it.mode='B';it.modelError='本地模型未能打开，仍可按文字找或自己选位置。请检查同目录的 assets/bge-zh.js。';paint();
  }
}
function select(i){
  if(i<0||i>=S.items.length)return;
  stopModel();S.i=i;S.job=null;paint();
}
function refList(){
  open('稿件里的插图');
  const items=el('div','choices');
  for(const x of S.items){
    const b=btn('','option'+(current()===x?' selected':''),()=>{close();select(x.index);});
    b.append(el('strong','',(x.index+1)+' · '+F.base(x.ref.path)),el('small','',[
      x.accepted?'已加入副本':x.skip?'已跳过':x.precheck.stop==='present'?'原引用在新稿里':'待查看',
      x.ref.title||'无小标题','旧稿第 '+x.ref.line+' 行'].join(' · ')));items.append(b);
  }body.append(items);
}
