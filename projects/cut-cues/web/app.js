import {builtins,nameOf,atLine} from './stories.js';
import {rehearse} from './rehearsal.js';
import {withinEditor} from './within.js';
import {schedulePictures,pictureList} from './camera.js';
let releaseTrial=null;
import {stage,frame} from './art.js';
import {canvas,sourceOf,render,saveMovie,stamp,subtitle,openMedia,moveTo,download} from './media.js';
const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)];
const key=document.querySelector('meta[name=room-key]').content;
const panel=$('panel'),content=$('body'), cn=$('monitor'), main=cn.getContext('2d',{alpha:false});
const base=canvas(1600,900), cams=['L','R','W'], buttons=all('.choices button');
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const state={film:builtins[0], plan:null, idx:1,ms:3100,mode:'raw',captions:true,
  learn:true, busy:false, effects:[], omit:null, last:null, playing:false,
  ask:false, loaded:null, exporting:null, stopped:false, stopTime:0};
let stampFrame,raf,clockStart,stopLook=null,toastTimer,pending=0,shotToken=0,thumbToken=0,dialogBack=null;
const byName=id=>[...builtins,state.loaded].find(f=>f?.id===id);
const who=shot=>nameOf(state.film,shot);
const pos=n=>String(n).padStart(2,'0');
const clip=(s,n=8)=>Array.from(s).length>n?Array.from(s).slice(0,n).join('')+'…':s;
const quote=(s,n)=>'“'+clip(s.replace(/[。，,]+$/,'')||s,n)+'”';
const compact=(s,n)=>quote(s.replace(/[。,，]+$/,'')||s,n);
const line=()=>state.film.lines[state.idx];
const shot=()=>state.plan.shots[state.idx];
const pinned=i=>[...state.plan.lessons].reverse().find(v=>v.film===state.film.id&&v.index===i&&v.mask===state.plan.masks[i]);
const examples=()=>state.plan.lessons.filter(l=>l.teach);

const activeShots=()=>state.omit?.shots||state.plan.shots;
function icon(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'), use=document.createElementNS(svg.namespaceURI,'use');
  svg.classList.add('ico');svg.setAttribute('aria-hidden','true');use.setAttribute('href','/icons.svg#'+name);svg.append(use);return svg;
}
for(const el of all('[data-i]'))el.replaceWith(icon(el.dataset.i));
for(const el of all('.picture em'))el.append(icon('check'));
function el(tag,cls='',value){
  const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;
}
function toast(message){
  clearTimeout(toastTimer);
  const e=$('toast');e.textContent=message;e.hidden=false;
  toastTimer=setTimeout(()=>e.hidden=true,3400);
}
function errorText(error){
  return error.name==='TypeError'&&String(error.message).includes('fetch')?
    '本机剪辑室已断开。请双击「打开别切」重新连接。':error.message||'刚才的操作没有完成。请重试。';
}
function alertMsg(e){
  const msg=typeof e==='string'?e:errorText(e);
  if(panel.open){
    const p=$('message')||el('p','warn');p.id='message';p.setAttribute('role','alert');p.textContent=msg;
    content.append(p);p.scrollIntoView({block:'nearest'});
  }else toast(msg);
}
function lock(fn){
  if(state.busy||state.exporting||state.stopped)return;
  state.busy=true;
  Promise.resolve().then(fn).catch(async e=>{
    if(e.status===409){
      closePanel();pause();
      try{
        state.plan=await request({op:'plan'},state.film,false);
        state.last=null;state.omit=null;state.effects=[];state.ask=false;
        refresh();fetchEffects();
      }catch{}
    }
    alertMsg(e);
  }).finally(()=>{state.busy=false});
}
async function request(action,film=state.film,keep=true){
  const payload={film:film.id,lines:film.lines,...action};
  if(keep&&state.plan){payload.book=state.plan.book;payload.rev=state.plan.rev}
  return await post('/api/room',payload);
}
async function post(url,data){
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-Room-Key':key},body:JSON.stringify(data)});
  const result=await response.json();
  if(!response.ok){const e=Error(result.error||'没有连上剪辑室，请重新打开页面。');e.status=response.status;throw e}
  return result;
}

function draw(preview=null){
  if(!state.plan)return;
  const story=state.film, ms=state.ms;
  if(story.video&&(story.video.readyState<2||story.video.seeking))return;
  const src=sourceOf(story,ms,base);
  const camera=preview||(state.mode==='raw'?'W':activeShots()[state.idx]);
  render(main,src,camera,story,ms,state.captions);
  if(!state.playing||stampFrame===undefined||Math.abs(ms-stampFrame)>100){
    for(const b of buttons)frame(b.querySelector('canvas').getContext('2d'),src,b.dataset.shot,story.framing);
    stampFrame=ms;
  }
  cn.setAttribute('aria-label',who(camera)+'画面，'+who(line().side)+'说'+line().text);
}
function displayMode(){
  const mode=state.mode;
  $('raw').setAttribute('aria-pressed',mode==='raw');$('cut').setAttribute('aria-pressed',mode==='cut');
  $('monitorTag').dataset.mode=mode;
  $('monitorTag').lastElementChild.textContent=mode==='raw'?'双人原片':('剪辑 · '+who(activeShots()[state.idx]));
  $('diffTag').hidden=!state.omit;
  if(state.omit)$('diffTag').textContent='暂时拿掉 '+sourceLabel(state.omit.lesson,6);
}
function setMode(mode){
  state.mode=mode;
  if(mode==='raw'&&state.omit){state.omit=null;paintStrip()}
  refresh(false);
}
function tickClock(){
  $('seek').value=state.ms;
  $('seek').style.setProperty('--pct',state.ms/state.film.duration*100+'%');
  $('now').textContent=stamp(state.ms);
  $('seek').setAttribute('aria-valuetext',stamp(state.ms)+'，'+line().text);
}
function setPosition(ms,reveal=false){
  state.ms=Math.max(0,Math.min(state.film.duration,ms));
  const idx=atLine(state.film.lines,state.ms);
  if(state.idx!==idx){
    state.idx=idx;state.ask=false;state.last=null;stampFrame=undefined;
    state.learn=pinned(state.idx)?.teach??true;
    changeSentence(reveal);
  }
  tickClock();
}
async function seek(ms,reveal=true){
  const token=++shotToken;
  setPosition(ms,reveal);
  if(state.film.video){
    try{await moveTo(state.film.video,state.ms)}
    catch(e){if(token===shotToken)alertMsg(e);return}
  }
  if(token===shotToken)draw();
}
function pause(){
  const wasPlaying=state.playing;state.playing=false;cancelAnimationFrame(raf);
  if(state.film.video)state.film.video.pause();
  $('play').replaceChildren(icon('play'));$('play').setAttribute('aria-label','播放');$('play').title='播放（空格）';
  $('player').classList.remove('playing');
  if(wasPlaying)changeSentence();
}
function restoreLook(){
  if(!stopLook)return;
  const back=stopLook;stopLook=null;
  state.last=back.last;state.ask=back.ask;
  state.idx=back.idx;changeSentence(true);seek(back.ms);
}
function halt(){pause();stopLook=null}
function finish(){
  pause();
  if(stopLook){restoreLook();return}
  state.ms=state.film.duration;
  tickClock();draw();
}
function playFrame(t){
  if(!state.playing)return;
  const v=state.film.video;
  const ms=v?v.currentTime*1000:(t-clockStart);
  if(ms>=state.stopTime||v?.ended){finish();return}
  if(ms>=state.ms+1000/35-1||ms<state.ms){
    setPosition(ms,true);draw();
  }
  raf=requestAnimationFrame(playFrame);
}
async function play(until=state.film.duration){
  if(!state.plan||state.exporting)return;
  if(state.playing){pause();restoreLook();return}
  if(state.ms>=state.film.duration-40)await seek(0);
  const v=state.film.video;
  try{
    if(v){await moveTo(v,state.ms);await v.play()}
  }catch{alertMsg('这个浏览器暂时无法播放这段视频。');return}
  state.playing=true;state.stopTime=until;clockStart=performance.now()-state.ms;
  $('play').replaceChildren(icon('pause'));$('play').setAttribute('aria-label','暂停');$('play').title='暂停（空格）';
  $('player').classList.add('playing');changeSentence();raf=requestAnimationFrame(playFrame);
}
function mid(story,i){
  const r=story.lines[i];return Math.round(r.start+(r.end-r.start)*.43);
}
async function jump(i,{ask=false,mode=state.mode,omit=null}={}){
  halt();state.omit=omit;state.last=null;state.ask=ask;
  state.idx=Math.max(0,Math.min(state.film.lines.length-1,i));state.mode=mode;
  state.learn=pinned(state.idx)?.teach??true;
  changeSentence(true);paintStrip();
  await seek(mid(state.film,state.idx));
}
async function context(){
  if(state.playing){pause();restoreLook();return}
  const i=state.idx,start=state.film.lines[Math.max(i-1,0)].start,
    end=state.film.lines[Math.min(i+1,state.film.lines.length-1)].end;
  stopLook={ms:state.ms,idx:i,last:state.last,ask:state.ask};
  state.mode='cut';displayMode();
  await seek(start);await play(end);
}

function buildStrip(){
  const film=state.film;
  const holder=$('strip');
  holder.replaceChildren();
  const frag=document.createDocumentFragment();
  film.lines.forEach((row,i)=>{
    const button=el('button','tile'), cell=el('span','cell'),chip=el('strong');
    button.type='button';button.dataset.idx=i;
    cell.append(canvas(300,169),el('time','',stamp(row.start)),chip);chip.hidden=true;
    button.append(cell,el('span','one-line line',row.text));
    button.onclick=()=>jump(i,{mode:'cut'});
    frag.append(button);
  });
  holder.append(frag);
  holder.scrollLeft=0;
  for(const tile of holder.children)observer.observe(tile);
}
const thumbCache=new Map(),tilesOnscreen=new Set();
let thumbBusy=false;
const observer=new IntersectionObserver(entries=>{
  for(const e of entries){
    if(e.isIntersecting&&e.target.isConnected)tilesOnscreen.add(e.target);
    else tilesOnscreen.delete(e.target);
  }
  serviceThumbs();
},{root:$('strip'),rootMargin:'160px'});
async function serviceThumbs(){
  if(thumbBusy)return;
  const started=thumbToken;
  thumbBusy=true;
  try{
    const current=thumbToken, film=state.film;
    if(!film.video){
      const artwork=canvas(1600,900);
      for(const tile of tilesOnscreen){
        if(thumbToken!==current)break;
        const i=Number(tile.dataset.idx);
        if(!tile.isConnected||thumbCache.has(i))continue;
        stage(artwork.getContext('2d'),film,mid(film,i));
        const small=canvas(600,338);
        small.getContext('2d').drawImage(artwork,0,0,small.width,small.height);
        thumbCache.set(i,small);thumb(tile);
      }
      return;
    }
    const video=el('video');
    video.muted=true;video.preload='auto';video.src=film.url;
    try{
      for(const tile of tilesOnscreen){
        if(thumbToken!==current)break;
        const i=Number(tile.dataset.idx);
        if(!tile.isConnected||thumbCache.has(i))continue;
        await moveTo(video,mid(film,i));
        if(thumbToken!==current)break;
        const small=canvas(570,Math.round(570*video.videoHeight/video.videoWidth));
        small.getContext('2d').drawImage(video,0,0,small.width,small.height);
        if(thumbCache.size>48)thumbCache.delete(thumbCache.keys().next().value);
        thumbCache.set(i,small);thumb(tile);
      }
    }finally{video.removeAttribute('src');video.load()}
  }catch{/* Keep the main frame and caption list usable if thumbnail decoding fails. */}
  finally{thumbBusy=false;if(started!==thumbToken)serviceThumbs()}
}
function thumb(tile){
  const i=Number(tile.dataset.idx), img=thumbCache.get(i);
  if(!img)return;
  frame(tile.querySelector('canvas').getContext('2d'),img,activeShots()[i],state.film.framing);
}
function paintStrip(){
  const plan=state.plan, shots=activeShots();
  for(const tile of $('strip').children){
    const i=Number(tile.dataset.idx), row=state.film.lines[i], tag=tile.querySelector('strong');
    tile.title=who(row.side)+'说'+quote(row.text,60)+' · 镜头给'+who(shots[i]);
    tile.setAttribute('aria-label','第'+(i+1)+'句，'+tile.title);
    tag.hidden=false;
    if(state.omit&&shots[i]!==plan.shots[i])tag.textContent='对照';
    else if(pinned(i))tag.textContent=pinned(i).teach?'你教的':'单改';
    else if(shots[i]!==plan.plain[i])tag.textContent='学来的';
    else tag.hidden=true;
    thumb(tile);
  }
}
function selectTile(reveal){
  const list=$('strip');
  const tile=list.children[state.idx];
  if(!tile)return;
  list.querySelector('[aria-current=true]')?.removeAttribute('aria-current');
  tile.setAttribute('aria-current','true');
  if(!reveal)return;
  const a=tile.getBoundingClientRect(),b=list.getBoundingClientRect();
  if(a.left<b.left+2||a.right>b.right-2)list.scrollBy({left:a.left-b.left-b.width/2+a.width/2,behavior:reduceMotion?'instant':'smooth'});
}

function sourceLabel(note,n=8){
  const r=byName(note.film)?.lines[note.index];
  return r?quote(r.text,n):note.film==='style'?'导入示范 '+(note.index+1):'自带片第 '+(note.index+1)+' 句';
}
function buttonAction(button,text,glyph,action,soft=false){
  button.hidden=!text;button.classList.toggle('soft',soft);
  button.replaceChildren(...(glyph?[icon(glyph),text]:[text]));
  button.onclick=action;
}
function nextFilm(){
  const i=builtins.indexOf(state.film);
  return builtins[(i+1)%builtins.length];
}
function availableProof(index){
  return state.effects.find(proof=>proof.changed.includes(index)&&
    !(proof.lesson.film===state.film.id&&proof.lesson.index===index));
}
function changeSentence(reveal=false){
  if(!state.plan)return;
  const {film,idx:i,plan,omit,last}=state,row=line(), speaker=who(row.side);
  const selected=activeShots()[i], current=who(selected), taught=pinned(i);
  const contextLine=quote(row.text,9), query=plan.query;
  const proof=availableProof(i);
  const siblings=film.lines.flatMap((_,j)=>j!==i&&plan.masks[j]===plan.masks[i]?[j]:[]);
  let headline=compact(row.text,7)+'，拍谁？', note=speaker+'在说话。我先拍'+current+'，你可以换个镜头。';
  let suggest='', text='连起来看',action=context,glyph='rewind',soft=true,more='',second=null;
  const showNextFilm=()=>{
    const target=nextFilm();
    text='换到《'+target.title+'》试试';action=()=>loadFilm(target);glyph='arrow';soft=false;
  };
  const showQuestion=()=>{
    text='看看第 '+(query+1)+' 句';glyph='arrow';soft=false;
    action=()=>jump(query,{ask:true,mode:'cut'});
  };
  if(omit){
    headline=selected===shot()?'这一刀没变':'这次拍'+current+'了';
    note='拿掉'+sourceLabel(omit.lesson)+'这次示范，重新剪了整段。'+
      (selected===shot()?'这句还留在'+current+'。':'刚才这里拍的是'+who(shot())+'。');
    text='放回示范';action=()=>{state.omit=null;refresh()};glyph='undo';soft=false;
    suggest='这只是对照。你的剪法还在。';
    const another=omit.changed.find(j=>j!==i);
    if(another!=null){
      more='看另一处差别';second=()=>jump(another,{mode:'cut',omit});
    }
  }else if(state.ask&&!taught){
    headline=contextLine+'也这样剪吗？';
    note='我想拍'+current+'，但还拿不准。点一下你想看的画面。';
    const lastTeach=examples().at(-1);
    if(lastTeach){
      const from=byName(lastTeach.film)?.lines[lastTeach.index];
      if(from&&row.end-row.start===from.end-from.start)note='它和'+sourceLabel(lastTeach)+'一样短。我想拍'+current+'。你会选谁？';
    }
  }else if(taught){
    headline='这一句，'+(selected==='W'?'拍双人':'留给'+current);
    note=taught.teach?'你选了'+current+'。我会参考这次选择，重剪相似的台词。':'只改这句，其他台词照旧。';
    const changed=last?.index===i?last.changes.filter(j=>j!==i):[];
    if(taught.teach&&plan.conflicts.includes(plan.masks[i])){
      note='相同线索下你教过不同剪法。我保留这两刀，先不拿它们去猜别的片子。';
    }
    if(taught.teach&&plan.changes_pending&&query!=null&&query!==i){
      suggest='听到'+quote(film.lines[query].text,7)+'时，我也会拍'+who(plan.shots[query])+'。这样剪吗？';
      showQuestion();
    }else if(taught.teach&&examples().length>=2){
      if(changed.length)suggest='另外 '+changed.length+' 句也跟着变了。';
      else suggest='换一组人，看看我会怎么剪。';
      showNextFilm();
    }else if(taught.teach&&query!=null){
      suggest='下一句我最拿不准的是'+quote(film.lines[query].text,11)+'。';
      showQuestion();
    }else if(siblings.length&&!taught.teach){
      text='对比另一句 '+quote(film.lines[siblings[0]].text,6);glyph='swap';action=()=>jump(siblings[0],{mode:'cut'});
    }
  }else if(proof){
    headline=quote(row.text,6)+'，我选了'+current;
    const exampleName=sourceLabel(proof.lesson,7);
    note='如果我没学过'+exampleName+'，这句会拍'+who(proof.shots[i])+'。';
    text='拿掉'+exampleName+(proof.lesson.film==='style'?' 试试':'试试');glyph='swap';soft=false;
    action=()=>previewOmit(proof,i);
    const next=film.lines.flatMap((_,j)=>j!==i&&availableProof(j)?[j]:[])[0];
    if(next!=null){more='再看 '+quote(film.lines[next].text,8);second=()=>jump(next,{mode:'cut'})}
    if(siblings.length){
      suggest='这几句线索相同。想区别处理，可以单独留下其中一句。';
      const j=siblings[0];more='看另一句 '+quote(film.lines[j].text,6);second=()=>jump(j,{mode:'cut'});
    }
  }else if(siblings.length){
    const match=film.lines[siblings[0]].text===row.text;
    headline=match?'两句'+quote(row.text,5)+'，一样剪吗？':'遇到相同线索，也这样剪吗？';
    note='我读到的线索一样。选好镜头后，点「只改第 '+(i+1)+' 句」就能区别处理。';
    text='去第 '+(siblings[0]+1)+' 句对照';glyph='swap';action=()=>jump(siblings[0],{mode:'cut'});
  }else if(!examples().length&&plan.query===i){
    headline=contextLine+'要切过去吗？';
    const prev=i>0?film.lines[i-1].side:null;
    if(prev&&prev!==row.side&&selected===row.side){
      note='我会从'+who(prev)+'切到'+speaker+'。点一幅画面，教我这句该拍谁。';
    }else note='我先拍'+current+'。点一幅画面，教我这句该拍谁。';
  }else if(!taught&&examples().length){
    if(selected!==row.side)note=speaker+'在说话，我把镜头给了'+current+'。你也可以选别的画面。';
    if(plan.conflicts.includes(plan.masks[i]))note='以前遇到相同的线索，你选过不同机位。我会等你自己定这一句。';
    const first=state.effects.flatMap(e=>e.changed).find(j=>availableProof(j)&&j!==i);
    if(first!=null){text='看看示范改了哪一刀';action=()=>jump(first,{mode:'cut'});glyph='arrow'}
    else if(query!=null&&query!==i){showQuestion()}
    else showNextFilm();
  }
  const rival=plan.engine==='simple'?plan.ensemble[i]:plan.simple.shots[i];
  if(!omit&&!taught&&rival!==selected){
    const other=who(rival);
    if(plan.engine==='simple'){
      if(!proof)note='这本用一条规则，这里拍'+current+'。综合剪法会拍'+other+'。';
    }else if(state.ask){
      headline=contextLine+'，你选谁？';
      note='我想拍'+current+'。如果只记一条“'+plan.simple.rule+'”，这里就该拍'+other+'。';
    }else if(!proof){
      note='我选'+current+'。只用一条规则会拍'+other+'。点画面教我，或点「为什么」比较。';
    }
  }
  if(state.playing){
    headline=quote(row.text,11);
    note=speaker+'在说话 · '+(state.mode==='raw'?'原片全景':'镜头给'+current);
    suggest='';text='在这里暂停';action=()=>{halt();refresh()};glyph='pause';soft=true;more='';
  }
  $('prompt').textContent=headline;$('note').textContent=note;
  $('suggest').hidden=!suggest;$('suggest').textContent=suggest;
  buttonAction($('continue'),text,glyph,action,soft);
  buttonAction($('also'),more,null,second);
  for(const b of buttons){
    const side=b.dataset.shot;
    b.querySelector('.person').textContent=who(side);
    b.setAttribute('aria-label','拍'+who(side));
    b.title='拍'+who(side)+'（'+(cams.indexOf(side)+1)+'）';
    b.setAttribute('aria-pressed',selected===side);b.disabled=!!omit;
  }
  $('why').disabled=!!omit;$('learn').disabled=!!omit;$('undo').disabled=!plan.undo||!!omit;$('export').disabled=!!omit;
  $('learn').setAttribute('aria-checked',state.learn);
  $('scope').textContent=state.learn?'先预演，再教它':'只改这一句';
  $('current').textContent=pos(i+1)+' / '+pos(film.lines.length);
  $('prev').disabled=i===0;$('next').disabled=i===film.lines.length-1;
  $('bottomHelp').textContent=film.video?'点台词改镜头 · 画面由本机浏览器裁切':'无声短片 · 点台词改镜头';
  selectTile(reveal);displayMode();
}
function refresh(strip=true){
  const {plan,film}=state;
  $('bookName').textContent=plan.title;$('title').textContent=film.title;
  $('count').hidden=!plan.lessons.length;$('count').textContent=plan.lessons.length;
  $('undo').disabled=!plan.undo||!!state.omit;
  $('sound').hidden=!film.video;$('framing').hidden=!film.video;
  $('sound').replaceChildren(icon(film.video?.muted?'mute':'sound'));
  $('captions').setAttribute('aria-pressed',state.captions);
  $('total').textContent=stamp(film.duration);$('seek').max=film.duration;
  $('export').disabled=!!state.omit;
  if(strip)paintStrip();
  changeSentence();tickClock();draw();
}
function previewOmit(proof,index){
  closePanel();jump(index,{mode:'cut',omit:proof});
}
async function getProof(note){
  const {shots}=await request({op:'compare',uid:note.uid});
  const changed=shots.flatMap((s,i)=>state.plan.shots[i]!==s?[i]:[]);
  return {lesson:note,shots,changed};
}
async function fetchEffects(){
  const task=++pending,plan=state.plan;
  const pool=examples().slice(-12);
  if(!pool.length)return;
  const effects=[];
  try{
    for(const lesson of pool){
      if(pending!==task)return;
      const proof=await getProof(lesson);
      if(proof.changed.length)effects.push(proof);
    }
  }catch{return}
  if(pending===task&&plan===state.plan){
    state.effects=effects;changeSentence();
  }
}
async function install(plan,film,opts={}){
  const {focus,mode,last,reset}=opts;
  halt();pending++;
  const changed=state.film!==film||!state.plan;
  state.film=film;state.plan=plan;state.omit=null;state.last=last||null;state.ask=false;state.effects=[];
  if(changed){
    thumbToken++;thumbCache.clear();tilesOnscreen.clear();observer.disconnect();
    buildStrip();
  }
  let i=focus??state.idx;
  if(changed||reset){
    const transfer=plan.shots.findIndex((s,j)=>s!==plan.plain[j]&&!(j in plan.pins));
    const safety=plan.lessons.find(n=>n.film===film.id);
    i=transfer>=0?transfer:(safety?.index??plan.query??0);
    state.mode=plan.lessons.length?'cut':'raw';
    if(film.video&&!plan.lessons.length)i=plan.query??0;
  }
  state.mode=mode??state.mode;
  state.idx=Math.min(i,film.lines.length-1);
  state.learn=pinned(state.idx)?.teach??true;
  if(changed||reset||focus!=null)await seek(mid(film,state.idx));
  refresh();selectTile(true);fetchEffects();
  if(changed&&innerWidth<=960)window.scrollTo({top:0,behavior:'instant'});
}
function loadFilm(film){
  lock(async()=>{
    halt();
    const plan=await request({op:'plan'},film);closePanel();
    await install(plan,film,{reset:true});
  });
}
function teach(cam){
  if(!state.plan||state.omit)return;
  if(state.busy||state.exporting||panel.open)return;
  halt();
  const index=state.idx,old=state.plan,film=state.film;
  const commit=async action=>{
    const plan=await request(action,film);
    const changes=plan.shots.flatMap((s,i)=>s!==old.shots[i]?[i]:[]);
    closePanel();
    await install(plan,film,{focus:index,last:{index,changes},mode:'cut'});
    const count=changes.filter(i=>i!==index&&(!action.extra||action.extra.next||i!==action.extra.index)).length;
    if(action.op==='commit')toast((plan.engine==='simple'?'已用一条规则':'已用综合剪法')+
      (count?' · 本片另改 '+count+' 句':' · 本片其余镜头不变'));
    else toast('只改第 '+(index+1)+' 句，原有示范保留');
  };
  if(!state.learn){lock(()=>commit({op:'set',shot:cam,index,teach:false}));return}
  releaseTrial=rehearse({panel,content,show,el,act,icon,lock,request,commit,alertMsg,
    film,index,cam,next:film.video?null:nextFilm(),alreadyTaught:!!pinned(index),masks:old.masks});
}
function compareMethods(){
  if(state.busy||state.exporting)return;
  const film=state.film,index=state.idx,old=state.plan;
  const commit=async action=>{
    if(action.engine===old.engine){closePanel();return}
    const plan=await request(action,film);
    closePanel();
    await install(plan,film,{focus:index,mode:'cut'});
    toast('已换成'+(plan.engine==='simple'?'一条规则':'综合剪法')+'，示范和指定机位不变');
  };
  releaseTrial=rehearse({panel,content,show,el,act,icon,lock,request,commit,alertMsg,
    film,index,next:film.video?null:nextFilm(),modeOnly:true,masks:old.masks});
}
function changeBook(op,fields={},message=''){
  lock(async()=>{
    halt();
    const p=await request({op,...fields});closePanel();
    await install(p,state.film,{reset:['create','select','delete'].includes(op)});
    if(message)toast(message);
  });
}

function show(title,back=null){
  releaseTrial?.();releaseTrial=null;
  halt();dialogBack=back;
  $('back').hidden=!back;$('heading').textContent=title;
  content.replaceChildren();panel.scrollTop=0;
  if(!panel.open)panel.showModal();
  $('dismiss').focus({preventScroll:true});
}
function closePanel(){
  releaseTrial?.();releaseTrial=null;
  panel.close();dialogBack=null;
}
function act(text,fn,glyph=null,cls='action'){
  const b=el('button',cls);
  if(glyph)b.append(icon(glyph));
  b.append(text);b.onclick=fn;return b;
}
function row(text,detail,fn,glyph,selected=false){
  const b=el('button','row'+(selected?' selected':''));
  if(glyph)b.append(icon(glyph));
  const box=el('span','grow',text);
  if(detail)box.append(el('small','',detail));
  b.append(box,icon(selected?'check':'arrow'));
  b.onclick=fn;return b;
}
function add(...items){content.append(...items)}
const para=(t,cls='')=>el('p',cls,t);
function filmPanel(){
  show('换一部短片');
  const list=el('div','group');
  for(const film of [...builtins,...(state.loaded?[state.loaded]:[])]){
    const card=row(film.title,film.location+' · '+stamp(film.duration),()=>loadFilm(film),null,state.film===film);
    const image=canvas(320,180);image.className='cover';
    const art=canvas(1600,900);
    if(!film.video||film.video.readyState>=2)frame(image.getContext('2d'),sourceOf(film,mid(film,Math.min(1,film.lines.length-1)),art),'W');
    card.prepend(image);list.append(card);
  }
  add(list,act('导入自己的素材',()=>importPanel(filmPanel),'folder','action soft'));
}
function attach(){
  $('play').onclick=() =>play();
  $('screenPlay').onclick=()=>play();
  $('prev').onclick=()=>jump(state.idx-1);
  $('next').onclick=()=>jump(state.idx+1);
  $('seek').oninput=()=>{halt();seek(Number($('seek').value));changeSentence()};
  $('raw').onclick=()=>setMode('raw');$('cut').onclick=()=>setMode('cut');
  $('captions').onclick=()=>{state.captions=!state.captions;refresh(false)};
  $('framing').onclick=framingPanel;
  $('sound').onclick=()=>{if(state.film.video){const v=state.film.video;v.muted=!v.muted;
    $('sound').title=v.muted?'取消静音':'静音';$('sound').setAttribute('aria-label',$('sound').title);refresh(false)}};
  $('full').onclick=async()=>{try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await $('player').requestFullscreen();
  }catch{toast('此浏览器不支持全屏。')}};
  $('preview').onclick=async()=>{halt();state.mode='cut';await seek(0);displayMode();await play()};
  $('learn').onclick=()=>{state.learn=!state.learn;changeSentence()};
  $('undo').onclick=()=>changeBook('undo',{},'已撤销上次修改');
  $('dismiss').onclick=()=>{if(!state.exporting)closePanel()};
  $('back').onclick=()=>dialogBack?.();
  panel.oncancel=e=>{if(state.exporting){e.preventDefault();state.exporting.abort()}else if(dialogBack){e.preventDefault();dialogBack()}};
  panel.onclick=e=>{if(e.target===panel&&!state.exporting){
    const a=panel.getBoundingClientRect();
    if(e.clientX<a.left||e.clientX>a.right||e.clientY<a.top||e.clientY>a.bottom)closePanel();
  }};
  panel.onclose=()=>{if(panel.open)return;releaseTrial?.();releaseTrial=null;if(!state.stopped)changeSentence()};
  for(const b of buttons)b.onclick=()=>teach(b.dataset.shot);
  $('films').onclick=filmPanel;$('why').onclick=()=>whyPanel();
  $('loadFilm').onclick=()=>importPanel();
  $('menu').onclick=()=>menuPanel();$('book').onclick=()=>bookPanel();
  $('keys').onclick=()=>keysPanel();$('lines').onclick=()=>linesPanel();
  $('export').onclick=()=>exportPanel();
  window.addEventListener('resize',()=>{if(!state.playing)draw()});
  document.addEventListener('keydown',e=>{
    if(!state.plan||panel.open||state.stopped||state.exporting||e.altKey||e.repeat)return;
    if(e.target instanceof HTMLInputElement)return;
    const k=e.key.toLowerCase();
    if(e.ctrlKey||e.metaKey){
      if(k==='z'){e.preventDefault();$('undo').click()}
      return;
    }
    if(k===' '&&e.target instanceof HTMLButtonElement&&e.target.matches(':focus-visible'))return;
    const mapping={' ':'play','arrowleft':'prev','arrowright':'next',c:'captions',f:'full',r:'raw',e:'cut','?':'keys'};
    if(mapping[k]){e.preventDefault();$(mapping[k]).click()}
    if(cams[Number(k)-1]&&!document.fullscreenElement){e.preventDefault();teach(cams[Number(k)-1])}
  });
}
async function initialize(){
  try{
    const plan=await request({op:'plan'},state.film,false);
    await install(plan,state.film,{reset:true});attach();
  }catch(e){console.error(e);alertMsg(e)}
}
initialize();

function whyPanel(){
  const {plan,film,idx}=state;
  const hard=pinned(idx), target=shot(), conflict=plan.conflicts.includes(plan.masks[idx]);
  const voting=plan.votes[idx];
  const preference=cams.slice().sort((a,b)=>voting[b]-voting[a])[0];
  const effect=availableProof(idx);
  show('为什么拍'+who(target)+'？');
  const top=el('div','sheet');
  const duration=(line().end-line().start)/1000;
  const chips=el('div','chips');
  chips.append(el('span','',duration.toFixed(2)+' 秒'));
  for(const name of plan.cues[idx])chips.append(el('span','',name));
  top.append(el('strong','',who(line().side)+'说'+quote(line().text,50)),chips);
  add(top);
  let reason=examples().length?'我用你教过的例子，比较不同的切法。':'现在还没有示范。我默认跟着说话的人。';
  if(effect&&!hard)reason+=' 拿掉'+sourceLabel(effect.lesson)+'，这里就会换成'+who(effect.shots[idx])+'。';
  if(hard)reason=hard.teach?'这一句你亲自选过。相似的台词也会参考这次选择。':'你指定这句拍'+who(target)+'。我不会拿它去猜别的句子。';
  if(conflict)reason+=' 我见过线索完全相同、选择却不同的例子，已经把这一组从学习中移开。';
  if(!hard&&plan.engine==='simple')reason+=' 这本用一条规则，“'+plan.simple.rule+'”。';
  if(!hard&&plan.engine!=='simple'&&target!==preference)reason+=' 单看这句，我更想拍'+who(preference)+'。把前后句一起考虑，为了少来回切，我选了'+who(target)+'。';
  add(para(reason));
  if(effect&&!hard)add(act('现在拿掉'+sourceLabel(effect.lesson)+'看一眼',()=>previewOmit(effect,idx),'swap'));
  const k=plan.simple.shots.findIndex((cam,j)=>cam!==plan.ensemble[j]);
  if(!hard&&plan.simple.shots[idx]!==plan.ensemble[idx]){
    const views=el('div','compare');
    const art=canvas(1600,900),src=sourceOf(film,state.ms,art);
    for(const [label,cam] of [['一条规则',plan.simple.shots[idx]],['综合剪法',plan.ensemble[idx]]]){
      const block=el('div'),pic=canvas(400,225);
      if(!film.video||film.video.readyState>=2)frame(pic.getContext('2d'),src,cam,film.framing);
      const btn=act('选'+who(cam),()=>{closePanel();teach(cam)},null,'soft');
      block.append(pic,el('div','',label),btn);views.append(block);
    }
    add(el('h3','','同样的示范，两种剪法'),para('同样的示范，只挑一条最符合的规则，会得到“'+plan.simple.rule+'”。'),views,
      para(state.learn?'选完先预演，确认后再保存。':'学习已关，选择只用在这句。','smallprint'));
  }else if(k>=0)add(row('两种剪法有一处不同','去看第 '+(k+1)+' 句 '+quote(film.lines[k].text,12),()=>{closePanel();jump(k,{ask:true,mode:'cut'})},'swap'));
  const part=el('div','sheet');
  const field=el('input');field.type='text';field.value=line().text;field.maxLength=300;
  field.setAttribute('aria-label','临时试一句新台词');field.id='probeText';
  const result=el('div');result.setAttribute('aria-live','polite');
  const run=()=>lock(async()=>{
    const value=field.value;
    const r=await request({op:'probe',index:idx,text:value});
    if(field.value!==value||!panel.open)return;
    const msg=r.same?'读到的线索完全一样。':r.before===r.after?'线索变了，镜头没变。':'镜头跟着变了。';
    const grid=el('div','compare');
    const art=canvas(1600,900),src=sourceOf(film,state.ms,art);
    for(const [prefix,cam] of [['原句',r.before],['替换后',r.after]]){
      const view=canvas(376,212),cell=el('div');
      if(!film.video||film.video.readyState>=2)frame(view.getContext('2d'),src,cam,film.framing);
      cell.append(view,el('span','',prefix+' · '+who(cam)));grid.append(cell);
    }
    result.replaceChildren(grid,para(msg+' '+r.cues.join('、')+'。','smallprint'));
  });
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();run()}};
  const flex=el('div','flex');field.className='grow';
  flex.append(field,act('试试',run,null,'bright'));
  const opts=el('div','flex');
  for(const example of ['嗯。','嗯？','没错。','等等！']){
    const option=act(example,()=>{field.value=example;run()},null,'quiet');opts.append(option);
  }
  part.append(el('b','','只换台词，会怎么剪？'),flex,opts,result,para('时长、发言人和前后句都不变。试剪时解除这句的手动指定，保留所有学习记录。不会保存。','smallprint'));
  add(part,row('它看得见什么？','查看切镜头和挑问题的依据',detailsPanel,'why'));
}
function detailsPanel(){
  show('小导播的依据',whyPanel);
  const p=state.plan, v=p.votes[state.idx];
  if(p.engine==='simple'){
    add(para('这本用一条规则。现在选中“'+p.simple.rule+'”。没遇到这种情况时跟着说话的人。'),
        para('我在 25 条规则里挑能解释最多示范的一条。打平时先选跟拍，再看附和、问句、听者反应、短插话等条件。你指定的镜头照旧。'),
        para('我只读字幕、发言方、时长、相邻轮次和你标的反应。画面、语气、表情和剧情都不参与判断。'),
        para('若还有好几种规则都说得通，我会试算多问哪一句，最可能减少本片其他位置的错误。选镜头后可以先看实际画面。'));
    return;
  }
  const table=el('div','sheet');
  table.append(para('只看这一句，各种剪法对三个机位的支持度'));
  const strip=el('div','chips');
  cams.forEach(c=>strip.append(el('span','',who(c)+' '+(100*v[c]).toFixed(1)+'%')));
  table.append(strip,para('这是候选剪法的加权票数。它反映分歧，不能当成正确率。','smallprint'));
  add(para('我能读到字幕、发言方、时长、相邻轮次和你标出的反应。画面、表情、语气和剧情都不进入判断。'),
    para('“嗯。”和“好。”属于词表中的附和。“嗯？”有问号，就换了一组线索。'),
    el('h3','','一刀怎样影响整段'),
    para('我保留 451 种可能的剪法。符合示范的剪法得到更多权重。再把前后句接起来，尽量减少来回闪切。你亲手指定的镜头优先。'),
    table,
    para('眼下权重最高的一种是“'+p.hypothesis+'”，占 '+(p.support*100).toFixed(1)+'%。其余剪法也有发言权。'),
    el('h3','','下一句怎么挑'),
    para('先看我打算改动、你还没教过的句子。如果没有，就看其他没教过的句子。两种随机抽到的剪法越可能选不同机位，我越想问。'),
    para('主界面会自动查最近 12 次教学的影响。更早的示范可以在「我的剪法」里逐条试。','smallprint'));
}
function linesPanel(){
  const film=state.film;
  show('全部台词');
  const list=el('div','group compact');
  for(const [i,r] of film.lines.entries()){
    const entry=el('button','row line-entry'+(state.idx===i?' selected':''));
    const body=el('span','grow');body.append(el('small','',who(r.side)+(r.moment?' · 标了听者反应':'')),el('span','',r.text));
    entry.append(el('time','',stamp(r.start)),body,el('small','',who(activeShots()[i])));
    entry.onclick=()=>{closePanel();jump(i,{mode:'cut'})};
    list.append(entry);
  }
  add(para('左边是说话的人，右边是画面里的人。','smallprint'),list);
  if(state.idx>5)requestAnimationFrame(()=>list.querySelector('.selected')?.scrollIntoView({block:'center'}));
}
function styleFile(){
  const data={format:'bieqie.style.v1',examples:examples().map(n=>[n.mask,n.shot])};
  if(state.plan.engine==='simple'){data.format='bieqie.style.v2';data.engine='simple'}
  if(!data.examples.length){alertMsg('先开着学习选一次镜头。');return}
  download(JSON.stringify(data,null,2),'别切-'+safeName(state.plan.title)+'.style.json');
}
function bookPanel(){
  show('我的剪法');
  const p=state.plan;
  const list=el('div','group compact');
  for(const book of p.books){
    list.append(row(book.title,book.id===p.book?'当前剪法 · '+(p.engine==='simple'?'一条规则':'综合剪法'):'',()=>book.id===p.book?closePanel():changeBook('select',{target:book.id}),'book',p.book===book.id));
  }
  if(p.books.length>4)list.classList.add('scroll');
  const controls=el('div','flex');
  controls.append(act('新建剪法',()=>newBook(false),'plus','soft grow'),act('导入剪法',()=>newBook(true),'folder','soft grow'));
  add(list,controls,el('hr'));
  const count=p.lessons.length;
  if(!count){
    add(para('选一幅画面，我就把这次示范记在这里。下次打开还在。'),
        para('想让朋友从零开始？新建一本剪法，你们的选择各自保存。','smallprint'));
  }else{
    const top=el('div','flex');
    top.append(el('b','grow','教过 '+examples().length+' 句 · 单改 '+(count-examples().length)+' 句'));
    if(examples().length)top.append(act('导出剪法',styleFile,'save','quiet'));
    add(top);
    if(examples().length)add(act('用已有示范比较两种剪法',compareMethods,'swap','action soft'));
    add(para('拿掉一条，看看这部片子会怎么变。对照结束后，示范还在。','smallprint'));
    const group=el('div','group');
    for(const note of [...p.lessons].reverse()){
      const item=el('div','lesson'),f=byName(note.film);
      const title=el('b','',sourceLabel(note,17)+' → '+(f?nameOf(f,note.shot):{L:'左边',R:'右边',W:'双人'}[note.shot]));
      const label=(f?f.title+' · 第 '+(note.index+1)+' 句':note.film==='style'?'导入的剪法':'自带片')+(note.teach?' · 参与学习':note.local?' · 只改这句':' · 旧版指定，参与排镜');
      const cmds=el('div','flex');
      const peek=act('拿掉试试',()=>lock(async()=>{
        const proof=await getProof(note);
        if(!proof.changed.length){
          detail.textContent='这段片子的机位没变。也许还有相似的示范，或这段里没遇到这种情况。';detail.hidden=false;
          return;
        }
        previewOmit(proof,proof.changed.includes(state.idx)?state.idx:proof.changed[0]);
      }),'swap','quiet');
      const detail=para('','smallprint');detail.hidden=true;
      cmds.append(peek);
      if(f)cmds.append(act('看原句',()=>lock(async()=>{
        const fresh=await request({op:'plan'},f);closePanel();
        await install(fresh,f,{mode:'cut'});await jump(note.index,{mode:'cut'});
      }),null,'quiet'));
      cmds.append(el('span','stretch'),act('移除',()=>changeBook('remove',{uid:note.uid},'已移除，可点撤销恢复'),null,'quiet del'));
      item.append(title,para(label,'smallprint'),para(note.cues.join('、'),'smallprint'),cmds,detail);group.append(item);
    }
    add(group);
  }
  if(p.books.length>1)add(act('删除这本剪法',deleteBook,'trash','quiet warn'));
}
function newBook(useFile){
  show(useFile?'导入剪法':'新建剪法',bookPanel);
  const input=el('input');input.placeholder='例如，喜欢双人镜头的我';input.maxLength=18;
  input.value=useFile?'朋友的剪法':'新剪法 '+(state.plan.books.length+1);
  const name=el('label','','剪法名称');name.append(input);
  const file=el('input');file.type='file';file.accept='.json';
  const label=el('label','','选择 .style.json 文件');label.append(file);
  const submit=async()=>{
    const title=input.value.trim();
    if(!title){alertMsg('请写一个名字。');return}
    const args={title};
    if(useFile){
      if(!file.files[0]||file.files[0].size>65536){alertMsg('请选一份「别切」导出的剪法。');return}
      try{args.style=JSON.parse(await file.files[0].text())}catch{alertMsg('无法读取剪法文件。');return}
    }
    changeBook('create',args,useFile?'已按这份剪法重剪':'新剪法可以开拍了');
  };
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)submit()};
  add(name);
  if(useFile)add(label,para('导入示范、机位和剪法模式。原片上单改的机位留在原处。','smallprint'));
  else add(para('新剪法从跟拍说话的人开始。原来教过的剪法可以随时切回。'));
  add(act(useFile?'导入并试剪':'从头教它',submit,'arrow'));
}
function deleteBook(){
  show('删除“'+state.plan.title+'”？',bookPanel);
  add(para('这本剪法里的所有示范、单独修改和撤销记录都会删除。其他剪法和素材不受影响。'),
      act('删除这本剪法',()=>changeBook('delete',{},'已删除'),'trash','action danger'),act('保留',bookPanel,null,'action soft'));
}

function importPanel(back=null){
  show('试剪自己的视频',back);
  const file=el('input'),srt=el('input');
  file.type='file';file.id='videoInput';file.accept='video/mp4,video/webm,video/quicktime,.mov,.m4v';
  srt.type='file';srt.id='srtInput';srt.accept='.srt';
  const f=el('label','','双人横屏视频 · MP4 或 WebM');f.append(file);
  const s=el('label','','带发言方的字幕 · UTF-8 SRT');s.append(srt);
  const example=el('div','sheet');
  example.append(para('00:00:02,650 → 00:00:03,600','mono'),el('b','','[右] 嗯。'),
    para('每句前写 [左] 或 [右]。要提醒我留意听者，在后面加 [反应]。','smallprint'),
    act('下载《末班车》的字幕模板',()=>download(subtitle(builtins[0].lines),'末班车.srt','text/plain;charset=utf-8'),'save','quiet'));
  const begin=act('按当前剪法试剪',()=>lock(async()=>{
    begin.disabled=true;begin.textContent='正在打开…';
    let loaded;
    try{
      loaded=await openMedia(file.files[0],srt.files[0]);
      if(!panel.open||!begin.isConnected){loaded.release();return}
      const plan=await request({op:'plan'},loaded);
      if(!panel.open||!begin.isConnected){loaded.release();return}
      const prev=state.loaded;state.loaded=loaded;
      closePanel();await install(plan,loaded,{reset:true});
      prev?.release();
    }catch(e){if(loaded!==state.loaded)loaded?.release();throw e}
    finally{begin.disabled=false;begin.textContent='按当前剪法试剪'}
  }),'film');
  add(para('选两人各占一半、机位固定的横屏视频。导入后，点播放条上的取景图标，可以分别调整左右近景。'),f,s,example,begin,
    para('视频留在浏览器。字幕和发言方交给本机剪辑室分析，不写入剪法。重新打开时再选同一组素材。','smallprint'),
    para('最多 10 分钟、256 MB、600 句。每个时刻只标一个发言人。','smallprint'));
}
function safeName(name){return name.replace(/[\\/:*?"<>|]/g,'_').slice(0,64)||'别切'}
function shotList(draft){
  const {film,plan}=state;
  const result=pictureList(film,schedulePictures(film,plan.shots,draft.changes));
  download(JSON.stringify(result,null,2),safeName(film.title)+(draft.changes.size?'-句内换镜':'')+'.cuts.json');
}
function checkBox(text,value) {
  const box=el('label','flex'),input=el('input');input.type='checkbox';input.checked=value;
  box.append(input,el('span','',text));return box;
}
function exportPanel(draft=null){
  show('导出《'+state.film.title+'》');
  const real=!!state.film.video&&!state.film.tracks;
  draft??={line:state.idx,changes:new Map(),captions:state.captions,live:real,raw:false};
  const clipName=safeName(state.film.title);
  const captions=checkBox('把字幕放进画面',draft.captions);
  const realtime=real;
  const live=checkBox('改用实时录制',draft.live);
  captions.firstChild.onchange=()=>{draft.captions=captions.firstChild.checked};
  live.firstChild.onchange=()=>{draft.live=live.firstChild.checked};
  const group=el('div','group compact');
  group.append(row('导出带左右标记的字幕','含台词和时间 · SRT',()=>download(subtitle(state.film.lines),clipName+'.srt','text/plain;charset=utf-8'),'caption'),
    row('导出镜头时间点','剪辑版每刀的机位与起止时间 · JSON',()=>shotList(draft),'list'));
  if(examples().length)group.append(row('把剪法交给朋友','示范的线索、机位与剪法模式 · JSON',styleFile,'book'));
  const source=el('select');source.setAttribute('aria-label','导出版本');
  source.append(new Option('剪好的片子','cut'),new Option('双人全景原片','raw'));
  const tweak=row('一句里换镜','说话的人不变，把后半句留给听者。',()=>{
    show('一句里换镜',()=>exportPanel(draft));
    releaseTrial=withinEditor({film:state.film,shots:state.plan.shots,draft,back:()=>exportPanel(draft),el,act,add,alertMsg});
  },'film');
  tweak.id='withinOpen';
  const notice=para('','changes-note');
  const changes=Array.from(draft.changes.keys()).sort((a,b)=>a-b).map(i=>i+1);
  notice.textContent='第 '+changes.slice(0,5).join('、')+(changes.length>5?' 等 '+changes.length:'')+' 句已微调。只用于本次剪辑版视频和镜头清单，关闭导出即清空。';
  function indicate(){
    tweak.hidden=source.value==='raw';
    notice.hidden=tweak.hidden||!changes.length;
  }
  source.value=draft.raw?'raw':'cut';indicate();
  source.onchange=()=>{draft.raw=source.value==='raw';captions.firstChild.checked=draft.captions=!draft.raw&&state.captions;indicate()};
  add(source,captions);
  if(!realtime)add(live);
  add(tweak,notice);
  add(act('保存视频',()=>renderFile(captions.firstChild.checked,live.firstChild.checked,source.value==='raw',draft),'save'),
    para(realtime?'这份素材需要实时录制。请留在当前页面，电脑繁忙时切点可能偏移。':state.film.tracks?(state.film.tracks.audio?'默认按原片时间逐帧导出 MP4，保留原有 AAC 声轨。':'这份原片没有声轨。默认按原片时间逐帧导出 MP4。')+' 遇到不兼容的设备，可以用实时录制。':'内置短片无声，输出 1280 × 720。浏览器无法逐帧导出时会实时录制。','smallprint'),el('hr'),group);
}
async function renderFile(captions,realtime,raw,draft){
  if(state.exporting)return;
  const story=state.film, plan=state.plan, controller=new AbortController();
  state.exporting=controller;
  show('正在导出');$('dismiss').disabled=true;
  const bar=el('progress'),number=el('b','mono','0%');bar.max=1;bar.value=0;
  const box=el('div','flex');box.append(bar,number);
  add(para('《'+story.title+'》 · '+(raw?'双人原片':'剪辑版')+' · '+stamp(story.duration)),box,para('请保持页面在前台。完成时浏览器会保存视频。','smallprint'),
    act('取消导出',()=>controller.abort(),'x','action soft'));
  try{
    const shots=raw?story.lines.map(()=>'W'):plan.shots;
    const pictures=!raw&&draft.changes.size?schedulePictures(story,shots,draft.changes):null;
    const blob=await saveMovie(story,shots,{captions,realtime,pictures,signal:controller.signal,progress:v=>{
      bar.value=v;number.textContent=Math.floor(v*100)+'%';
    }});
    if(controller.signal.aborted){exportPanel(draft);return}
    const file=safeName(story.title)+(raw?'-双人原片':pictures?'-句内换镜':'-剪辑版')+(blob.type.includes('mp4')?'.mp4':'.webm');
    download(blob,file);show('视频已生成');
    if(draft.changes.size)add(act('保留微调，返回导出',()=>exportPanel(draft),'list','quiet'));
    add(para(file+' · '+(blob.size/1048576).toFixed(1)+' MB'),para('打开浏览器的下载列表查看。'),
      act('回到剪辑室',closePanel,'check'),act('再保存一次',()=>download(blob,file),'save','quiet'));
  }catch(e){
    exportPanel(draft);
    if(e.name!=='AbortError')alertMsg(errorText(e)+' 可以先保存镜头时间点。');
  }finally{state.exporting=null;$('dismiss').disabled=false}
}
function menuPanel(){
  show('剪辑室');
  const list=el('div','group compact');
  list.append(row('一分钟上手','用两句台词教会小导播',guidePanel,'spark'),
    row('导入自己的素材','本机横屏视频和带发言方的字幕',()=>importPanel(menuPanel),'folder'),
    row('快捷键','键盘也可以选机位',()=>keysPanel(menuPanel),'keys'),
    row('关闭本机剪辑室','停掉这次启动的服务，保留剪法',stopPanel,'power'));
  add(list);
}
function guidePanel(){
  show('一分钟教会它',menuPanel);
  add(para('在《末班车》里，企鹅插了句“嗯”。小猫还没讲完，你想把镜头留在小猫脸上。'),
    el('h3','','1　点小猫的画面'),
    para('选「用综合剪法」。小导播连短短的“真的？”也不切了。点「看看第 4 句」，再点小猫，先别保存。'),
    el('h3','','2　看第 5 句'),
    para('小猫说“以后可以每天来接你了”，两种剪法拍的人不同。点「连着看」比较前后句。点关闭，改选企鹅，确认「用综合剪法」。'),
    el('h3','','3　去《八月的雪》'),
    para('换了两个人，座位也反过来了。狐狸说“对”时，镜头还在白熊。狐狸问“嗯？”时，镜头回到狐狸。'),
    el('h3','','4　试着拿掉一句'),
    para('点「拿掉」看同一秒会拍谁。也可以点「为什么」，把台词临时改成另一句。'),
    el('h3','','再难一点'),
    para('《搬走那天》有两声一模一样的“嗯”。先看第 5 句的双人原片，再点狐狸，选「只改第 5 句」。注意她的眼睛。'),
    act('新开一本，从头试',()=>{state.film===builtins[0]?newBook(false):guideStart()},'plus'),
    act('回去剪现在这段',closePanel,null,'quiet'));
}
function guideStart(){
  lock(async()=>{
    const p=await request({op:'plan'},builtins[0]);
    await install(p,builtins[0],{reset:true});newBook(false);
  });
}
function keysPanel(back=null){
  show('快捷键',back);
  for(const [label,k] of [['播放或暂停','空格'],['上一句、下一句','←  →'],['选左边、右边、双人','1   2   3'],
    ['原片、剪辑','R   E'],['全屏、显示字幕','F   C'],['撤销上次修改','Ctrl + Z'],['返回或关闭面板','Esc']]){
    const line=el('div','flex');line.append(el('span','grow',label),el('kbd','',k));add(line);
  }
  add(para('聚焦在按钮时可按回车或空格。数字键按当前开关进入预演或只改这句。预演时用左右键看变化，Esc 退出。','smallprint'));
}
function stopPanel(){
  show('关闭本机剪辑室？',menuPanel);
  add(para('这次启动的窗口都会断开。剪法已在本机保存，自己的素材下次需要重新选择。'),
    act('保存状态并关闭',()=>lock(async()=>{
      await post('/api/stop',{});
      state.stopped=true;state.loaded?.release();closePanel();
      $('room').hidden=true;document.querySelector('header').hidden=true;$('stopped').hidden=false;
    }),'power','action danger'),act('继续剪',closePanel,null,'action soft'));
}

function framingPanel(){
  const story=state.film, f=story.framing;if(!f)return;
  show('调整取景');
  const trial=JSON.parse(JSON.stringify(f));
  let active=shot()==='R'?'R':'L';
  const group=el('div','segment'),stage=canvas(704,396);
  stage.style.borderRadius='12px';
  const redraw=()=>{
    if(story.video.readyState>=2)frame(stage.getContext('2d'),story.video,active,trial);
  };
  const controls=el('div','group');
  const sync=()=>{
    [...group.children].forEach((b,i)=>b.setAttribute('aria-pressed',cams[i]===active));
    controls.replaceChildren();
    for(const [key,title,min,max] of [['y','上下',0,100],['x','左右',-18,18],['w','远近',34,68]]){
      const slider=el('input','grow');slider.type='range';slider.min=min;slider.max=max;
      slider.value=Math.round(trial[active][key]*100);
      slider.oninput=()=>{trial[active][key]=Number(slider.value)/100;redraw()};
      const label=el('label','flex',title);label.append(slider);controls.append(label);
    }
    redraw();
  };
  for(const side of ['L','R'])group.append(act(who(side),()=>{active=side;sync()},null,'grow'));
  sync();
  add(group,stage,controls,para('两侧可以分别调整。这次打开的整段素材和导出视频都会用这个取景。','smallprint'),
      act('应用取景',()=>{story.framing=trial;closePanel();refresh();toast('已应用到这部片子')},'check'),
      act('恢复初始取景',()=>{trial.L={w:.5,x:0,y:.4};trial.R={...trial.L};sync()},null,'quiet'));
}

