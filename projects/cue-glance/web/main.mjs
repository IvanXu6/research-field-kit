import {el,icon,decorate,put,show,pressed,replaceIcon,textNode,notify,ask,pickFile,captions,timeline} from './ui.mjs';
import {camName,at,draw,time,single,checkPlan,overlay,hidden,conflict,addInfo,newPiece,linePiece,frameByFace,
  defaultFrame,clamp,videoKey,markers,DRAFT,parseProject,dumpProject} from './edit.mjs';
import {openVideo,analyze,seek,isStopped,demoFile,thumbs,render,exportTracks,download} from './media.mjs';
import {rank} from './rank.mjs';

const vision=!!globalThis.portableParts?.model;
decorate();
// Dismiss transient hints as soon as the next interaction starts.
for(const input of ['pointerdown','keydown','change'])document.addEventListener(input,()=>{
  if(!el('toast').hidden)notify('');
},true);
const on=(id,fn)=>el(id).onclick=fn;
const $$=selector=>document.querySelectorAll(selector);
const dialogOpen=()=>document.querySelector('dialog[open]');
const ctx=id=>el(id).getContext('2d',{alpha:false});
const monitor=ctx('monitor'),cinema=ctx('cinemaPic');
let page='start',src,desk,loading,encoder,thumbCtrl,preview,homeAnim=0,anim=0,action=0,until=0;
let muted=false,dirty=false,visual='try',tab='open',which=null,firstFrame,originalFile;
const cache=new Map(),undo=[];
const current=()=>desk?.items.find(p=>p.id===which);
const kept=()=>desk.items.filter(p=>p.status==='keep');
const camMode=()=>el('cinema').open;
const now=()=>Math.round((src?.video.currentTime||0)*1000);
const stem=()=>src.file.name.replace(/\.[a-z0-9]{1,6}$/i,'').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').slice(0,77)||'余光';
const sameShot=(plan,p)=>plan.clips.every(c=>c.end_ms<=p.from||c.start_ms>=p.to||c.shot===p.side);
const inSpan=(p,t)=>p&&t>=p.from&&t<p.to;
function switchPage(id){
  page=id;
  for(const name of ['start','loading','desk','closed'])show(name,name===id);
  document.body.classList.toggle('editing',id==='desk');
  show('change',id==='desk');show('quit',id!=='closed');show('help',id!=='closed');
  el('home').disabled=id==='closed';
  put('headTitle',id==='desk'?src.file.name:id==='closed'?'已退出':'反应镜头');
  document.title=id==='desk'?'余光 · 剪辑台':'余光 · 反应镜头';
  window.scrollTo({top:0});
}
function stopPreview(){
  if(!preview)return;
  cancelAnimationFrame(homeAnim);preview.video.pause();
  el('watch').closest('.film').classList.remove('playing');
  el('watch').querySelector('span.watchPill span').textContent='再看 4 秒';
  replaceIcon('watch','play');el('watch').setAttribute('aria-label','重播四秒试剪示范');
}
const sampleFrame={L:{w:.56,x:0,y:.394},R:{w:.56,x:0,y:.394}};
function showExample(){
  if(!preview)return;
  const video=preview.video,ms=video.currentTime*1000;
  const cut=ms>=8680&&ms<10210;
  draw(ctx('poster'),video,cut?'R':'W',sampleFrame);
  document.querySelector('.needle').style.left=clamp((ms-7440)/40,0,100)+'%';
  put('demoTime',time(ms));put('shotLabel',cut?'右边特写':'双人原画');
}
async function loadExample(){
  try{
    el('watch').disabled=true;
    originalFile=await demoFile();
    preview=await openVideo(originalFile);
    await seek(preview.video,8320);showExample();el('watch').disabled=false;
    el('resumeSample').disabled=false;
    if(location.hash==='#cut'&&page==='start')el('resumeSample').click();
  }catch{put('shotLabel','试剪片暂不可用');el('demo').disabled=true}
}
on('watch',async()=>{
  if(!preview)return;
  if(!preview.video.paused){stopPreview();return}
  try{
    const v=preview.video;
    await seek(v,7440);
    if(page!=='start')return;
    await v.play();el('watch').closest('.film').classList.add('playing');
    replaceIcon('watch','pause');el('watch').querySelector('span.watchPill span').textContent='暂停';
    el('watch').setAttribute('aria-label','暂停示范');
    function drawHome(){
      if(page!=='start')return stopPreview();
      showExample();
      if(v.currentTime>=11.44||v.paused)return stopPreview();
      homeAnim=requestAnimationFrame(drawHome);
    }
    drawHome();
  }catch{notify('浏览器没能播放试剪片。可以选择自己的视频。')}
});
function release(){
  pause();
  loading?.abort();loading=null;
  thumbCtrl?.abort();stripCtrl?.abort();cache.clear();undo.length=0;
  el('strip').replaceChildren();stripKey=null;
  src?.close();src=null;desk=null;which=null;dirty=false;
  el('list').replaceChildren();el('matches').replaceChildren();put('cue','');
  for(const id of ['monitor','cinemaPic','framing','scanImage','signal'])ctx(id).clearRect(0,0,el(id).width,el(id).height);
}
async function canLeave(){
  if(!dirty)return true;
  pause();
  return ask('还没保存这次修改','换片或退出会清除这次编辑。想下次继续的话，先在「导出」里保存草稿。','放弃修改');
}
async function back(){
  if(page==='closed'||(page==='start'&&!desk))return;
  if(!await canLeave())return;
  release();notify('');switchPage('start');
}
on('home',back);on('change',back);on('cancel',back);
on('quit',async()=>{
  stopPreview();pause();
  if(!await canLeave())return;
  globalThis.releasePortable?.();
  globalThis.portableParts=null;
  release();preview?.close();preview=null;originalFile=null;switchPage('closed');
});
if(!vision){
  document.querySelector('.lead').textContent='放进一条双人视频和字幕，找出一秒以内的短回应。听前后几句，选要不要给另一边一个特写。';
  document.querySelector('#filter option[value=quiet]').hidden=true;
  el('visionInfo').hidden=true;el('optionalInfo').hidden=false;
  document.querySelector('.locator').lastChild.textContent=' 双人剪辑 · 字幕与手剪';
}
on('help',()=>{stopPreview();pause();el('guide').showModal()});
on('credit',()=>{stopPreview();el('guide').showModal();el('guide').scrollTop=el('guide').scrollHeight});
on('pick',()=>{stopPreview();pickFile('file',(_,files)=>loadSelected(files))});
async function sample(keep){
  if(page!=='start'||!originalFile)return;
  stopPreview();
  try{
    const seed=await (await fetch('../examples/review.yuguang.json')).json();
    const text=await (await fetch('../examples/moving.srt')).text();
    if(keep)seed.items.find(p=>p.id==='m2').status='keep';
    if(page==='start')await load(originalFile,{seed,demoText:text,keep});
  }catch{notify('示例没有读完，请重新打开完整网页。')}
}
on('demo',()=>sample(false));
on('resumeSample',()=>sample(true));
on('manual',()=>{if(page==='loading'&&src){loading?.abort();loading=null;openDesk([],null)}});
async function loadSelected(files){
  const text=files.filter(f=>/\.(srt|vtt)$/i.test(f.name));
  const data=files.filter(f=>/\.json$/i.test(f.name));
  const film=files.filter(f=>!data.includes(f)&&!text.includes(f));
  if(film.length!==1||data.length>1||text.length>1){
    await ask('请选一条视频','可以同时选一份字幕和一份剪法或草稿。重新打开草稿时请带上相同的原片。');
    return;
  }
  await load(film[0],{json:data[0],text:text[0]});
}
async function load(file,companions={}){
  if(page!=='start')return;
  stopPreview();notify('');
  const ctrl=new AbortController();loading=ctrl;
  switchPage('loading');el('manual').disabled=true;
  put('skipScan',companions.text?'先按台词找':'先手剪或局部找');
  const photo=ctx('scanImage');photo.fillStyle='#253832';photo.fillRect(0,0,960,540);
  put('loadingTitle',vision&&!companions.seed?'正在找动作':'正在打开视频');put('scanHint','正在本机读取画面…');
  el('fill').style.width='0%';put('scanSpan','00:00');put('rate','0%');
  try{
    const opened=await openVideo(file,ctrl.signal);
    if(ctrl!==loading){opened.close();return}
    src=opened;src.companions=companions;
    if(companions.seed){
      const key=await videoKey(file);
      if(ctrl!==loading)return;
      const draft=parseProject(companions.seed,key,src.duration);
      loading=null;openDesk([],null);
      desk.key=key;desk.items=draft.items;desk.frame=draft.base.frame;
      desk.base=draft.base;desk.imported=draft.base;desk.mode='import';tab=companions.keep?'keep':'open';
      desk.caps=captions(companions.demoText,src.duration);
      selectGroup();refreshThumbs();
      const target=desk.items.find(x=>x.id==='m2');
      if(target)selectItem(target,false);
      notify(companions.keep?'第二声“嗯”已留给右边。点「连看前后」看切换。':'两声“嗯”都在画外。先试第二声，点「连看前后」。',5000);
      return;
    }
    if(companions.json&&/\.yuguang\.json$/i.test(companions.json.name)){
      loading=null;openDesk([],null);return;
    }
    if(!vision){loading=null;openDesk([],null);return}
    el('manual').disabled=false;
    const {video:v,duration}=src;
    function drawScan(){if(loading===ctrl&&v.readyState>=2)draw(photo,v,'W')}
    v.onseeked=drawScan;drawScan();
    let last=-9999;
    const {rows}=await analyze(src,(ms,count,mode)=>{
      if(loading!==ctrl)return;
      if(count){
        put('scanHint',mode==='player'?'正在逐帧读取这个格式，可能慢一些。':'正在看两边的脸有没有低下又抬起。');
        put('scanSpan',time(ms,0)+' / '+time(duration,0));
        const rate=Math.min(99,Math.round(ms/duration*100));put('rate',rate+'%');el('fill').style.width=rate+'%';
        if(ms-last>=1000&&mode==='index'&&!v.seeking){last=ms;v.currentTime=ms/1000}
      }else put('scanHint','画面和声音都留在浏览器里。');
    },ctrl.signal);
    if(ctrl!==loading)return;
    loading=null;openDesk(rows,rank(rows,duration));
  }catch(e){
    if(isStopped(e)||ctrl!==loading)return;
    loading=null;
    if(src&&!companions.seed){
      el('manual').disabled=true;
      if(await ask('无法自动找动作',e.message,'手动剪辑')){openDesk([],null);return}
    }else await ask('这段视频还打不开',e.message);
    release();switchPage('start');
  }
}

function openDesk(rows,result){
  const items=addInfo(rows,result?.items||[]);
  const frame=rows.length?frameByFace(rows,items,src.w/src.h):defaultFrame();
  const base=single(src.duration,'W',frame);
  desk={items,rows,base,frame,imported:null,mode:'W',caps:[],final:base,cover:result?.cover||null,tracks:exportTracks(src)};
  desk.fullScan=Boolean(rows.length);
  desk.scanned=[];
  dirty=false;undo.length=0;tab='open';visual='try';which=items[0]?.id||null;
  el('filter').value='all';el('base').value='W';el('timing').hidden=true;el('trim').setAttribute('aria-expanded','false');
  const v=src.video;
  v.onseeked=paint;v.onpause=transportIcon;v.onplay=transportIcon;v.onended=()=>{pause();paint()};
  v.muted=muted;syncSound();
  el('position').max=el('cinemaSeek').max=src.duration;
  put('duration','/ '+time(src.duration,0));
  switchPage('desk');refresh();refreshThumbs();
  jump(current()?.t||0);
  const source=src;
  const extra=source.companions||{};
  void (async()=>{
    if(extra.json)await loadPlan(extra.json);
    if(extra.text&&src===source)await readSubs(extra.text);
  })();
}
function pause(){
  action++;until=0;cancelAnimationFrame(anim);
  if(src){src.video.pause();transportIcon()}
}
function transportIcon(){
  if(!src)return;
  const key=src.video.paused?'play':'pause';
  replaceIcon('play',key);replaceIcon('cinemaPlay',key);
  el('play').setAttribute('aria-label',src.video.paused?'播放':'暂停');
}
async function jump(t,run=false,end=0){
  if(!src)return;
  pause();
  const id=action,v=src.video;
  try{
    await seek(v,t);
    if(id!==action)return;
    paint();
    if(run)await startPlaying(id,end);
  }catch(e){if(id===action&&!isStopped(e))notify('暂时无法定位到这一帧，请换一个时间。')}
}
async function startPlaying(id,end=0){
  until=end;
  const v=src.video;
  try{await v.play()}catch{if(id===action)notify('请再点一次播放。');return}
  if(id!==action)return;
  function loop(){
    if(!src||id!==action)return;
    paint();
    if(v.paused||v.ended||(until&&now()>=until)){pause();return}
    anim=requestAnimationFrame(loop);
  }
  loop();
}
function togglePlay(){
  if(!src||page!=='desk')return;
  if(!src.video.paused)return pause();
  if(now()>=src.duration-50)return jump(0,true);
  pause();startPlaying(action);
}
function context(){
  const p=current();
  if(!p)return;
  jump(Math.max(0,p.from-1300),true,Math.min(src.duration,p.to+1300));
}
function paint(){
  if(!desk||!src||src.video.readyState<2)return;
  const v=src.video,t=now(),p=current();
  if(camMode()){
    draw(cinema,v,at(desk.final,t),desk.final.frame);el('cinemaSeek').value=t;put('cinemaTime',time(t));return;
  }
  let shot=at(desk.final,t);
  if(visual==='original')shot='W';
  else if(visual==='prior')shot=at(desk.base,t);
  else if(inSpan(p,t))shot=p.side;
  draw(monitor,v,shot,desk.base.frame);
  const flag=shot==='W'?'双人同框':camName[shot]+'特写';
  put('currentShot',flag);
  put('elapsed',time(t));
  el('position').value=t;
  el('head').style.left=(100*t/src.duration)+'%';
  const line=desk.caps.find(r=>r.a<=t&&t<r.b);
  show('cue',!!line);if(line&&el('cue').textContent!==line.body)put('cue',line.body);
}
function setVisual(mode){
  visual=mode;
  for(const id of ['original','prior','try'])pressed(id,id===mode);
  paint();
}
for(const name of ['original','prior','try'])on(name,()=>setVisual(name));
on('surface',togglePlay);on('play',togglePlay);on('context',context);
for(const id of ['position','cinemaSeek']){
  const range=el(id);
  range.oninput=()=>{pause();src.video.currentTime=Number(range.value)/1000;paint()};
  range.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();jump(now()+(e.key==='ArrowLeft'?-100:100))}};
}
function syncSound(){
  if(src)src.video.muted=muted;
  replaceIcon('sound',muted?'mute':'sound');
  const label=muted?'打开声音':'静音';
  el('sound').title=label;el('sound').setAttribute('aria-label',label);
}
on('sound',()=>{muted=!muted;syncSound()});
on('full',()=>{
  pause();firstFrame=now();
  el('cinema').showModal();
  jump(0,true);
});
on('cinemaPlay',togglePlay);on('cinemaPic',togglePlay);
el('cinema').onclose=()=>{if(src)jump(firstFrame||0)};

function snapshot(){
  return structuredClone({items:desk.items,base:desk.base,imported:desk.imported,mode:desk.mode,which,tab,filter:el('filter').value,dirty});
}
function checkpoint(){
  undo.push(snapshot());if(undo.length>60)undo.shift();dirty=true;
}
on('undo',()=>{
  const prev=undo.pop();if(!prev)return;
  const {filter,...rest}=prev;({tab,which,dirty}=prev);
  for(const k of ['base','items','mode','imported'])desk[k]=rest[k];
  el('filter').value=filter;visual='try';refresh();refreshThumbs();jump(current()?.t??now());
  notify('已撤销上一步。',1700);
});
function filtered(){
  const f=el('filter').value;
  const group=desk.items.filter(p=>p.status===tab&&(f==='all'||f===p.side||f==='quiet'&&p.quiet&&p.side===p.origin||f==='hidden'&&hidden(desk.base,p)));
  return tab==='keep'?group.sort((a,b)=>a.from-b.from):group;
}
function refreshThumbs(){
  thumbCtrl?.abort();thumbCtrl=new AbortController();cache.clear();
  for(const image of $$('#list .thumbnail img'))image.remove();
  const items=[...desk.items].sort((a,b)=>Number(b.id===which)-Number(a.id===which));
  thumbs(src,items,desk.base.frame,thumbCtrl.signal,(id,value)=>{
    cache.set(id,value);
    const wrap=el('pic'+id);
    if(wrap)addPreview(wrap,value);
  }).catch(()=>{});
}
function addPreview(owner,value){
  const img=new Image();img.src=value;img.alt='';owner.replaceChildren(img);
}
let stripCtrl,stripKey=null;
function previewFrames(){
  const p=current(),side=p?.origin;
  const key=p&&!p.manual?[p.id,p.t,side,JSON.stringify(desk.base.frame)].join(':'):null;
  if(key===stripKey)return;
  stripKey=key;stripCtrl?.abort();el('strip').replaceChildren();show('stripPanel',false);
  if(!key)return;
  const near=desk.rows.filter(r=>r[side]&&Math.abs(r.t-p.t)<=660);
  const high=arr=>arr.sort((a,b)=>a[side].y-b[side].y)[0]?.t;
  const points=[high(near.filter(r=>r.t<p.t-100))??Math.max(0,p.t-360),p.t,
    high(near.filter(r=>r.t>p.t+100))??Math.min(src.duration-1,p.t+360)];
  if(!points.every(Number.isFinite))return;
  const strip=el('strip'),items=[];
  put('stripTitle',camName[side]+'的动作前后');
  for(const [i,t] of points.entries()){
    const b=textNode('button','',i===1?'center':'');
    const cell=textNode('span','','thumbnail');
    cell.id='strip'+i;
    b.append(cell,textNode('span',time(t,2),'mono'));
    b.setAttribute('aria-label','定位到 '+time(t,2));
    b.onclick=()=>{setVisual('original');jump(t)};
    strip.append(b);
    items.push({id:cell.id,t,side});
  }
  show('stripPanel',true);stripCtrl=new AbortController();
  thumbs(src,items,desk.base.frame,stripCtrl.signal,(id,v)=>addPreview(el(id),v)).catch(e=>{
    if(!isStopped(e)&&key===stripKey)show('stripPanel',false);
  });
}
function renderRows(){
  const list=el('list'),top=list.scrollTop;
  const rows=filtered();
  list.replaceChildren();
  for(const [id,state] of [['todo','open'],['kept','keep'],['skipped','skip']]){
    const count=desk.items.filter(p=>p.status===state).length;
    el(id).querySelector('b').textContent=count;pressed(id,tab===state);
  }
  if(!rows.length){
    const no=textNode('div','','noRows');let title,hint,cta,handler;
    if(el('filter').value!=='all'){
      title='这个条件下没有镜头';hint='其他动作还在，试试放宽筛选。';
      cta='看全部动作';handler=()=>{el('filter').value='all';selectGroup()};
    }else if(!desk.items.length){
      title=desk.rows.length?'没找到清楚的往返动作':'手动试剪';
      hint=!vision?'载入字幕查短句，或拖到想剪的画面手动添加。':desk.fullScan?'拖动进度条，在喜欢的地方手动加特写。':'拖动进度条或按字幕找一句话，再选「找附近的动作」。';
    }else if(tab==='open'){
      title='这一轮看完了';hint=kept().length?'从头看看节奏，随时可以回来微调。':'还没有保留的特写，可以回到略过的镜头。';
      cta=kept().length?'预览成片':'看看略过的';handler=()=>el(kept().length?'full':'skipped').click();
    }else if(tab==='keep'){title='还没有保留的特写';hint='回到待看，点「保留特写」后会出现在这里。'}
    else{title='没有略过的片段';hint='略过的片段可以随时重新选用。'}
    no.append(textNode('b',title),textNode('p',hint));
    if(cta){const b=textNode('button',cta,'line');b.onclick=handler;no.append(b)}
    list.append(no);
  }
  for(const p of rows){
    const b=textNode('button','','row');
    b.dataset.id=p.id;
    b.setAttribute('aria-current',String(p.id===which));
    const thumb=textNode('span','','thumbnail');thumb.id='pic'+p.id;
    if(cache.has(p.id))addPreview(thumb,cache.get(p.id));
    const label=textNode('span','','words');
    const topLine=textNode('b',camName[p.side]);
    topLine.append(textNode('span',time(p.t,2),'mono'));
    const cap=desk.caps.find(c=>c.a<=p.t&&p.t<c.b)?.body;
    const info=p.manual?'按时间选取':p.origin!==p.side?'已换到另一边':p.repeat?'接连低头又抬起':'低头又抬起';
    const note=hidden(desk.base,p)?'原先在画外':p.quiet&&p.origin===p.side?'嘴部动得少':'';
    label.append(topLine,textNode('small',cap||[info,note].filter(Boolean).join(' · ')));
    b.append(thumb,label,icon(p.status==='keep'?'check':'play'));
    b.onclick=()=>selectItem(p,true,b);
    list.append(b);
  }
  list.scrollTop=top;
  const selected=list.querySelector('[aria-current=true]');
  if(selected&&innerWidth>820){
    const r=selected.getBoundingClientRect(),bounds=list.getBoundingClientRect();
    if(r.bottom>bounds.bottom)list.scrollTop+=r.bottom-bounds.bottom+6;
    else if(r.top<bounds.top)list.scrollTop-=bounds.top-r.top+6;
  }
  put('clipTip',tab==='keep'?'按时间排列。成片只包括已留的特写。':tab==='skip'?'选中后仍能保留这一处。':desk.rows.length?'点一处听前后。低头看纸也可能入选。':'点一处看前后。只把喜欢的镜头留下。');
}
function updateTrack(){
  const wrap=el('marked');wrap.replaceChildren();
  timeline(desk.rows,desk.items,desk.base,src.duration);
  for(const p of desk.items){
    if(p.status==='skip'&&p.id!==which)continue;
    const tick=document.createElement('i');tick.className=p.status;
    tick.style.left=(p.t/src.duration*100)+'%';wrap.append(tick);
  }
  const p=current();
  if(p){
    const zone=textNode('i','','chosen');zone.style.left=(p.from/src.duration*100)+'%';zone.style.width=((p.to-p.from)/src.duration*100)+'%';wrap.append(zone);
  }
}
function updateEdit(){
  const p=current();show('choose',!!p);show('emptyEdit',!p);el('context').disabled=!p;
  show('nearAgain',vision&&!!p&&!desk.fullScan);
  show('near',vision&&(!desk.fullScan||src.duration>16000));
  el('undo').disabled=!undo.length;
  put('saveCount',kept().length?'· '+kept().length:'');
  if(!p){
    put('emptyHint',kept().length?'保留了 '+kept().length+' 处。可预览成片或继续补镜头。':
      (!vision||(desk.fullScan&&src.duration<=16000))?'拖到想剪的画面，手动选一个特写。':'停在你关心的地方，只看附近最多 16 秒。');
    return;
  }
  pressed('faceL',p.side==='L');pressed('faceR',p.side==='R');
  put('len',((p.to-p.from)/1000).toFixed(2)+' 秒');
  el('setIn').querySelector('b').textContent=time(p.from,2);
  el('setOut').querySelector('b').textContent=time(p.to,2);
  const used=p.status==='keep';
  const collides=kept().some(o=>conflict(p,o));
  const unchanged=sameShot(desk.base,p);
  el('keep').disabled=!used&&(collides||unchanged);
  el('keep').querySelector('span').textContent=used?'撤下特写':'保留特写';
  replaceIcon('keep',used?'undo':'check');
  put('skip',used?'下一处':p.status==='skip'?'放回':'略过');
  el('skip').disabled=used&&filtered().length<=1;
  const why=collides?'与已留的特写重叠。请调短时间，或先撤下那一处。':
    unchanged?'原剪法已经在看这一边。可以换到另一边。':
    used?'这一处已保留。调整起止时间和左右会直接更新成片。':
    p.manual?'按时间选取。先看左右，点时长可以微调开始和结束。':
    p.side!==p.origin?'已换到另一边。原动作在'+camName[p.origin]+'。':
    hidden(desk.base,p)?'原剪法在看'+camName[at(desk.base,p.t)]+'。对比「原剪法」和「试剪」听听效果。':
    p.quiet?'这几帧嘴部动得少。听听前后，看看是谁在回应。':
    '发言的人也会点头。先听前后，再决定要不要留。';
  put('reason',why);el('reason').classList.toggle('warn',unchanged||collides);
}
function refresh(){
  desk.final=overlay(desk.base,kept());
  el('base').querySelector('[value=import]').hidden=!desk.imported;el('base').value=desk.mode;
  const prior=desk.mode!=='W';
  el('filter').querySelector('[value=hidden]').hidden=!prior;
  if(!prior&&el('filter').value==='hidden')el('filter').value='all';
  show('prior',prior);if(!prior&&visual==='prior')visual='try';
  if(which&&!filtered().some(p=>p.id===which))which=filtered()[0]?.id||null;
  previewFrames();renderRows();updateTrack();updateEdit();setVisual(visual);
  const missed=desk.cover?['L','R'].filter(k=>desk.cover[k]<.67):[];
  const extent=desk.fullScan||!desk.scanned.length?'':'只查过 '+desk.scanned.map(([a,b])=>time(a,0)+'–'+time(b,0)).slice(-2).join('、')+(desk.scanned.length>2?' 等 '+desk.scanned.length+' 段':'')+'。';
  put('gaps',extent+(missed.length?missed.map(k=>camName[k]+'约 '+Math.round(desk.cover[k]*100)+'% 的抽样画面能看清脸').join('，')+'。没标出的时间也值得手动看。':''));
}
function selectItem(p,play=false,focus){
  if(!p)return;
  which=p.id;visual='try';refresh();
  if(focus){
    const b=el('list').querySelector('[aria-current=true]');b?.focus({preventScroll:true});
    if(innerWidth<=820&&el('monitor').getBoundingClientRect().top<0)el('desk').scrollIntoView({block:'start'});
  }
  if(play)context();else jump(p.t);
}
function selectGroup(){
  which=filtered()[0]?.id||null;visual='try';refresh();
  if(current())jump(current().t);else pause();
}
el('filter').onchange=selectGroup;
for(const [id,state] of [['todo','open'],['kept','keep'],['skipped','skip']])on(id,()=>{tab=state;selectGroup()});
function cycle(direction){
  const rows=filtered();if(!rows.length)return;
  const i=rows.findIndex(p=>p.id===which);
  selectItem(rows[(i+direction+rows.length)%rows.length],true);
}
function decide(status){
  const p=current();if(!p)return;
  if(status==='keep'&&el('keep').disabled)return;
  const rows=filtered(),idx=rows.findIndex(r=>r.id===which);
  if(status==='keep'){
    try{overlay(desk.base,[...kept(),p])}catch(e){notify(e.message);return}
  }
  checkpoint();pause();
  p.status=status;
  which=(rows[idx+1]||rows[idx-1])?.id??null;
  visual='try';refresh();
  const next=current();
  jump(next?next.t:p.t);
  notify(status==='keep'?'已留 '+time(p.t,2)+' 的'+camName[p.side]+'特写'+(next?'，已切到下一处。':'。'):
    status==='skip'?'已略过，可在「略过」里找回。':'已放回待看。',2300);
}
on('keep',()=>decide(current()?.status==='keep'?'open':'keep'));
on('skip',()=>{if(current()?.status==='keep')cycle(1);else decide(current()?.status==='skip'?'open':'skip')});
function changePiece(changes,where){
  const p=current();if(!p)return;
  const updated={...p,...changes};
  if(updated.to-updated.from<240||updated.from<0||updated.to>src.duration){notify('起止点要在片内，特写至少留 0.24 秒。');return}
  if(p.status==='keep'&&kept().some(q=>conflict(updated,q))){notify('已经碰到相邻特写。');return}
  if(p.status==='keep'&&sameShot(desk.base,updated)){notify('原来就看这一侧，可直接撤下这刀。');return}
  checkpoint();pause();Object.assign(p,changes);visual='try';
  if(!filtered().includes(p))el('filter').value='all';
  refresh();if(changes.side)refreshThumbs();
  const point=where==='from'?p.from:where==='to'?Math.max(p.from,p.to-65):clamp(p.t,p.from,p.to-65);
  jump(point);
}
for(const id of ['L','R'])on('face'+id,()=>{if(current()?.side!==id)changePiece({side:id})});
on('trim',()=>{
  const hidden=el('timing').hidden;show('timing',hidden);
  el('trim').setAttribute('aria-expanded',String(hidden));
});
$$('[data-nudge]').forEach(b=>b.onclick=()=>{
  const [key,by]=b.dataset.nudge.split(',');
  changePiece({[key]:clamp(current()[key]+Number(by),0,src.duration)},key);
});
on('setIn',()=>changePiece({from:now()},'from'));
on('setOut',()=>changePiece({to:now()},'to'));
function manual(line){
  const cue=Number.isInteger(line?.a)&&Number.isInteger(line?.b);
  const t=cue?Math.floor((line.a+line.b)/2):now();
  if(cue){
    const already=desk.items.find(p=>p.manual&&p.t===t);
    if(already){
      tab=already.status;el('filter').value='all';selectItem(already,true);
      notify('已打开上次试剪的这一句。');return;
    }
  }
  if(desk.items.length>=550)return notify('当前草稿已经有 550 处，请分段剪。');
  pause();checkpoint();
  const p=cue?linePiece(line,desk.items,desk.base):newPiece(desk.items,t,src.duration,at(desk.base,t)==='L'?'R':'L');
  while(desk.items.some(q=>q.id===p.id))p.id='m'+(Number(p.id.slice(1))+1);
  desk.items.unshift(p);el('filter').value='all';tab='open';which=p.id;visual='try';refresh();refreshThumbs();
  if(cue){context();notify('按字幕时间试剪。听听左右对不对。')}
  else {jump(t);notify('已在播放位置加了一处候选，选好左右后记得保留。')}
}
on('add',manual);on('addAlt',manual);

// Search around a playhead or transcript line. Keep all user choices, even
// on overlapping searches. A cached analysis can be reused after undo.
async function near(){
  if(!vision)return;
  if(!desk||dialogOpen())return;
  pause();
  const project=desk,source=src,t=now(),end=src.duration;
  const a=clamp(Math.round(t/125)*125-8000,0,Math.max(0,Math.ceil((end-16000)/125)*125));
  const b=Math.min(end,a+16000);
  const within=r=>r.t>=a&&r.t<b;
  let rows;
  if(project.fullScan||project.scanned.some(([x,y])=>x<=a&&b<=y)){
    rows=project.rows.filter(within);
  }else{
    const ctrl=new AbortController(),dialog=el('look');
    put('nearStatus',time(a,1)+' – '+time(b,1)+'　正在载入画面…');el('nearFill').style.width='0%';
    dialog.oncancel=e=>{e.preventDefault();ctrl.abort()};
    el('endLook').onclick=()=>ctrl.abort();
    dialog.showModal();
    let local,err;
    try{
      local=await openVideo(source.file,ctrl.signal);
      ({rows}=await analyze(local,(ms,count)=>{
        if(!count)return;
        put('nearStatus',time(a,1)+' – '+time(b,1)+'　已查看 '+count+' 帧');
        el('nearFill').style.width=clamp(100*(ms-a)/(b-a),0,99)+'%';
      },ctrl.signal,[a,b]));
    }catch(e){err=e}
    finally{local?.close();dialog.close()}
    if(project!==desk)return;
    if(err||!rows){
      if(isStopped(err))notify('已取消，现有剪法没变。');
      else await ask('附近的动作没查完',err?.message||'可以手动加特写。');
      return;
    }
    project.scanned.push([a,b]);
    project.rows=project.rows.filter(r=>!within(r)).concat(rows).sort((x,y)=>x.t-y.t);
    project.cover=Object.fromEntries(['L','R'].map(k=>[k,project.rows.filter(r=>r[k]).length/Math.max(1,project.rows.length)]));
    if(a===0&&b===end)project.fullScan=true;
  }
  const found=addInfo(rows,rank(rows,end).items.slice(0,5));
  const fresh=[],seen=[];
  const used=new Set(project.items.map(p=>p.id));
  let number=0;
  for(const p of found){
    const match=project.items.find(q=>!q.manual&&p.origin===q.origin&&Math.abs(p.t-q.t)<=350);
    if(match){seen.push(match);continue}
    if(fresh.length+project.items.length>=550)break;
    while(used.has('p'+number))number++;
    p.id='p'+number++;fresh.push(p);
  }
  if(fresh.length){
    if(!project.items.length&&!dirty&&!project.imported&&desk.mode==='W'&&!undo.length){
      project.frame=frameByFace(rows,fresh,source.w/source.h);
      project.base=single(end,'W',project.frame);
    }
    project.items.unshift(...fresh);
  }
  const first=fresh[0]||seen.find(p=>p.status==='open')||seen[0];
  if(!first){
    if(!project.items.length||!current())which=null;
    refresh();notify(project.items.length>=550?'草稿已有 550 处，请分段处理。':'这段没找到明显的往返动作。可以听原声，手动加特写。',4500);return;
  }
  tab=first.status;el('filter').value='all';
  selectItem(first);if(fresh.length)refreshThumbs();
  notify(fresh.length?'附近新增 '+fresh.length+' 处。点「连看前后」听原声。':'这一处已经在「'+({open:'待看',keep:'已留',skip:'略过'})[tab]+'」里。');
}
on('near',near);on('nearAgain',near);

async function sourceKey(){
  if(!desk.key)desk.key=videoKey(src.file);
  return desk.key;
}
async function loadPlan(file){
  pause();
  try{
    if(file.size>1048576)throw Error('剪法或草稿请控制在 1 MB 内。');
    const raw=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
    if(raw.format===DRAFT){
      const draft=parseProject(raw,await sourceKey(),src.duration);
      if(!await ask('继续剪这份草稿？','原片相符。草稿中保留了 '+draft.items.filter(p=>p.status==='keep').length+' 处特写。当前编辑可用撤销找回。','载入草稿'))return;
      checkpoint();desk.items=draft.items;desk.imported=draft.base;desk.base=draft.base;desk.mode='import';
      tab=kept().length?'keep':'open';dirty=false;
    }else{
      const plan=checkPlan(raw,src.duration);
      overlay(plan,kept());
      if(!await ask('把这份剪法铺在特写下面？','共 '+plan.clips.length+' 段，时长 '+time(plan.duration_ms,2)+'。旧清单只记时间，请确认来自同一原片。已留的特写会叠加在上面。','载入剪法'))return;
      checkpoint();desk.imported=plan;desk.mode='import';desk.base=plan;tab='open';
    }
    el('filter').value='all';selectGroup();refreshThumbs();
    notify(raw.format===DRAFT?'草稿已恢复。':'已载入。可筛选「原剪法没拍到」。');
  }catch(e){await ask('这份文件没有载入',e instanceof SyntaxError?'请使用完整的 .cuts.json 或 .yuguang.json。':e.message)}
}
on('import',()=>{pause();pickFile('json',loadPlan)});
el('base').onchange=async()=>{
  const id=el('base').value;
  if(id===desk.mode)return;
  const plan=id==='import'?structuredClone(desk.imported):single(src.duration,id,desk.frame);
  try{overlay(plan,kept())}catch(e){notify(e.message);el('base').value=desk.mode;return}
  if(desk.mode==='import'&&!await ask('暂时换掉载入的剪法？','已留的特写不动。选回「我的旧剪法」可恢复。','切换画面')){el('base').value=desk.mode;return}
  checkpoint();pause();desk.mode=id;desk.base=plan;visual='try';refresh();refreshThumbs();
  notify('特写之外会使用'+(id==='import'?'原剪法':camName[id]+'画面')+'。');
};

let box,boxSide;
function setBox(side){
  boxSide=side;
  for(const id of ['L','R'])pressed('box'+id,id===side);
  for(const name of ['x','y','w'])el(name).value=String(Math.round(box[side][name]*100));
  drawBox();
}
function drawBox(){
  draw(ctx('framing'),src.video,boxSide,box);
  for(const name of ['x','y','w'])el(name).nextElementSibling.textContent=el(name).value+'%';
}
on('crop',()=>{
  pause();box=structuredClone(desk.base.frame);
  setBox(current()?.side??'L');el('framer').showModal();
});
for(const id of ['L','R'])on('box'+id,()=>setBox(id));
for(const name of ['x','y','w'])el(name).oninput=()=>{box[boxSide][name]=+el(name).value/100;drawBox()};
on('resetBox',()=>{box[boxSide]={...desk.frame[boxSide]};setBox(boxSide)});
on('useBox',()=>{
  checkpoint();desk.base={...desk.base,frame:box};
  el('framer').close();visual='try';refresh();refreshThumbs();notify('已更新这两侧的取景。');
});

function lineMode(short){
  desk.shortMode=short;
  pressed('shortLines',short);pressed('allLines',!short);show('shortTip',short);showLines();
}
on('allLines',()=>lineMode(false));on('shortLines',()=>lineMode(true));
function showLines(){
  const q=el('search').value.trim().toLowerCase();
  const fast=desk.shortMode;
  const matches=desk.caps.filter(c=>(!fast||c.b-c.a<=1000)&&c.body.toLowerCase().includes(q));
  const list=el('matches');list.replaceChildren();
  for(const line of matches.slice(0,120)){
    const b=textNode('button','');
    b.append(textNode('span',time(line.a,2),'mono'),textNode('span',line.body));
    if(fast)b.append(textNode('span',((line.b-line.a)/1000).toFixed(2)+' 秒','clipLen'));
    b.onclick=()=>{
      if(fast){el('captions').close();manual(line);return}
      el('captions').close();which=null;visual='original';refresh();jump(line.a,true,Math.min(line.b+450,src.duration));
      notify((!vision||(desk.fullScan&&src.duration<=16000))?'到想剪的地方暂停，再选「手动加」。':'可以选「找附近的动作」，只查这一小段。');
    };list.append(b);
  }
  if(!matches.length)list.append(textNode('p',fast?'没有符合条件的短句。切回「查找台词」，或清空搜索框。':'没有这几个字，换个词试试。'));
  if(matches.length>120)list.append(textNode('p','先列出 120 行，输入更多字可以缩小范围。','fine'));
  list.scrollTop=0;
}
async function readSubs(file){
  try{
    if(file.size>1200000)throw Error('请用 1.2 MB 以内的 UTF-8 字幕。');
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    desk.caps=captions(text,src.duration);
    el('search').value='';renderRows();paint();lineMode(false);el('captions').showModal();
  }catch(e){await ask('这份字幕没有载入',e instanceof TypeError?'请把字幕另存为 UTF-8 格式。':e.message)}
}
el('search').oninput=showLines;
on('subtitles',()=>{
  pause();
  if(desk.caps.length){showLines();el('captions').showModal()}
  else pickFile('srt',readSubs);
});
on('replaceSubs',()=>{el('captions').close();pickFile('srt',readSubs)});
on('removeSubs',()=>{desk.caps=[];el('captions').close();renderRows();paint();notify('已移除预览字幕。')});

function exporting(active){
  for(const b of el('out').querySelectorAll('button'))if(b.id!=='stopExport')b.disabled=active;
  show('busyExport',active);
  if(active)el('out').dataset.busy='yes';
  else{
    delete el('out').dataset.busy;el('movie').disabled=!desk.tracksOk;el('marks').disabled=!kept().length;
  }
}
on('save',async()=>{
  pause();
  const count=kept().length;
  put('summary',count?'保留 '+count+' 处特写，成片时长 '+time(src.duration,2)+'。待看的候选不会剪进去。':
      '还没保留特写。现在导出会沿用原剪法，可以先保存草稿。');
  put('outMsg','');el('movie').disabled=true;el('marks').disabled=!count;
  put('movieHint','正在核对视频格式…');el('out').showModal();
  const project=desk,tracks=await project.tracks;if(project!==desk)return;
  desk.tracksOk=!!tracks;
  el('movie').disabled=!tracks;
  put('movieHint',tracks?'画面 1280 × 720，'+(tracks.audio?'保留原 AAC 音轨。':'原视频没有音轨。')+'预览字幕不写入画面。':
    '这段视频无法直接编码。可先下载剪法，用随附脚本在本机重剪。');
});
on('movie',async()=>{
  const tracks=await desk.tracks;if(!tracks)return;
  const ctrl=new AbortController();encoder=ctrl;exporting(true);
  const bar=el('busyExport').querySelector('.meter div');bar.style.width='0%';
  put('outMsg','开始逐帧剪辑…');
  try{
    const movie=await render(src,tracks,desk.final,p=>{
      const n=Math.round(p*100);bar.style.width=n+'%';put('outMsg','正在剪辑 '+n+'%');
    },ctrl.signal);
    download(movie,stem()+'-余光.mp4');put('outMsg','已生成 MP4，请到浏览器下载记录查看。');
  }catch(e){put('outMsg',isStopped(e)?'已取消，剪法还在。':e.message)}
  finally{encoder=null;exporting(false)}
});
on('cuts',()=>{download(JSON.stringify(desk.final,null,2),stem()+'.cuts.json');put('outMsg','已生成剪法，带走时请保留同一份原片。')});
on('marks',()=>{download('\uFEFF'+markers(kept()),stem()+'-特写.srt');put('outMsg','已生成特写标记，可放在剪辑软件的字幕轨上。')});
on('draft',async()=>{
  el('draft').disabled=true;
  try{
    const obj=dumpProject(await sourceKey(),desk.base,desk.items);
    download(JSON.stringify(obj,null,2),stem()+'.yuguang.json');dirty=false;
    put('outMsg','已生成草稿。下次把原片和草稿一起拖进来即可。');
  }catch{put('outMsg','草稿没有保存成功。请先下载剪法。')}
  finally{el('draft').disabled=false}
});
on('stopExport',()=>encoder?.abort());
el('out').oncancel=e=>{if(encoder)e.preventDefault()};

document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing)return;
  if(camMode()&&e.code==='Space'&&!e.target.closest('button')){e.preventDefault();togglePlay();return}
  if(dialogOpen()||page!=='desk'||e.target.closest('input,select,textarea,[contenteditable=true]'))return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();el('undo').click();return}
  if(e.metaKey||e.altKey||e.ctrlKey)return;
  if(e.code==='Space'&&e.target.closest('button')&&e.target!==el('surface')&&!e.target.closest('.row,#context'))return;
  const keys={Space:togglePlay,KeyR:context,KeyJ:()=>cycle(1),KeyK:()=>cycle(-1),
    KeyA:()=>{if(current()&&current().status!=='keep')el('keep').click()},
    KeyD:()=>{if(current()?.status==='open')el('skip').click()},
    KeyB:()=>setVisual(visual==='try'?'original':'try'),
    ArrowLeft:()=>jump(now()-100),ArrowRight:()=>jump(now()+100)};
  if(keys[e.code]){e.preventDefault();if(!e.repeat||e.code.startsWith('Arrow'))keys[e.code]()}
});
for(const type of ['dragenter','dragover'])window.addEventListener(type,e=>{
  if(!e.dataTransfer?.types.includes('Files'))return;
  e.preventDefault();
  if(page==='start'&&!dialogOpen())show('drop',true);
});
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)show('drop',false)});
window.addEventListener('drop',e=>{
  e.preventDefault();show('drop',false);
  const f=e.dataTransfer?.files[0];
  if(!f||dialogOpen())return;
  if(page==='start')loadSelected([...e.dataTransfer.files]);
  else if(page==='desk'){
    if(/\.json$/i.test(f.name))loadPlan(f);
    else if(/\.(srt|vtt)$/i.test(f.name))readSubs(f);
    else notify('想换视频，请先点「换片」。');
  }
});
window.addEventListener('beforeunload',e=>{
  if(dirty||encoder){e.preventDefault();e.returnValue=''}
});
window.addEventListener('pagehide',()=>{pause();stopPreview()});
loadExample();

