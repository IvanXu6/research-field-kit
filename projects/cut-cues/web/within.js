import {nameOf} from './stories.js';
import {canvas,moveTo,sourceOf,render} from './media.js';

// This draft belongs to the export dialog. It never enters the lesson API.
export function withinEditor({film,shots,draft,back,el,act,add,alertMsg}){
  const root=el('div','within');
  const pick=el('select');pick.id='withinLine';pick.setAttribute('aria-label','选一句台词');
  for(const [i,r] of film.lines.entries()){
    const short=Array.from(r.text).slice(0,26).join('');
    pick.append(new Option((draft.changes.has(i)?'✓ ':'')+'第 '+(i+1)+' 句 · '+short,i));
  }
  const picture=el('div','monitor');
  const cn=canvas(960,540),ctx=cn.getContext('2d');
  const time=el('span','roll-time'),camera=el('span','roll-cam');
  picture.append(cn,time,camera);
  const line=el('div','line-info');
  const controls=el('div','within');
  const group=el('div','camera-flow');
  function choose(id,label){
    const box=el('label','grow',label);
    const menu=el('select');menu.id=id;
    for(const cam of ['L','R','W'])menu.append(new Option(nameOf(film,cam),cam));
    box.append(menu);group.append(box);
    return menu;
  }
  const from=choose('withinFrom','先拍');
  group.append(el('span','arrow','→'));
  const to=choose('withinTo','再拍');
  const play=act('连着看',toggle,'play','soft');play.id='withinPlay';
  const top=el('div','position'),offset=el('div','exact-cut');
  const slider=el('input');slider.type='range';slider.id='withinAt';slider.step='1';
  slider.setAttribute('aria-label','从这句开头到换镜的毫秒数');
  const change=el('input');change.id='withinTime';change.type='number';change.step='0.001';change.min='0.001';change.inputMode='decimal';
  change.setAttribute('aria-label','开口后几秒换镜');
  offset.append('开口后',change,'秒换镜');
  top.append(offset,play);
  const strip=el('div','adjust');
  function step(d,label){
    const button=act(d<0?'−':'+',()=>{slider.value=Number(slider.value)+d;showAtCut()},null,'soft');
    button.title=label;button.setAttribute('aria-label',label);return button;
  }
  strip.append(step(-10,'提前 10 毫秒'),slider,step(10,'推迟 10 毫秒'));
  const tick=el('div','tick');
  const length=el('span');
  tick.append(el('span','','0 秒'),el('span','','每次微调 10 毫秒'),length);
  const apply=act('用于这次导出',()=>{
    draft.line=index;draft.changes.set(index,proposal());back();
  },'check');
  apply.id='withinApply';
  const clear=act('这句恢复原剪法',()=>{
    draft.line=index;draft.changes.delete(index);back();
  },null,'cancel-point');
  clear.id='withinRemove';
  const tiny=el('p','smallprint','这一句短得放不下两个画面。请另选一句。');
  const hint=el('p','smallprint','画面从切点后的第一帧开始换，保持到下句开始或片尾。只改本次导出，台词和剪法本保持原样。');
  controls.append(picture,line,group,top,strip,tick,apply,clear,hint);
  root.append(pick,controls,tiny);
  add(root);
  let index, row, loop=0, closed=false, busy=false, epoch=0,lastFrom,lastTo,seekTarget=null,seeking=false;
  const source=canvas(1600,900);
  const video=film.video?el('video'):null;
  if(video){video.preload='auto';video.playsInline=true;video.muted=film.video.muted;video.src=film.url}
  const proposal=()=>({from:from.value,to:to.value,at:row.start+Number(slider.value)});
  const seconds=ms=>(ms/1000).toFixed(3);
  function display(ms){
    if(closed||video&&video.readyState<2)return;
    const pick=ms<proposal().at?from.value:to.value;
    render(ctx,video||sourceOf(film,ms,source),pick,film,ms,draft.captions);
    time.textContent=seconds(ms-row.start)+' s';
    camera.textContent=nameOf(film,pick);
    cn.setAttribute('aria-label',seconds(ms-row.start)+' 秒，拍'+camera.textContent);
  }
  function halt(){
    epoch++;busy=false;video?.pause();cancelAnimationFrame(loop);
    play.replaceChildren('连着看');play.disabled=false;
  }
  async function still(ms){
    seekTarget=ms;
    if(!video){display(ms);return}
    if(seeking)return;
    seeking=true;
    try{
      while(!closed&&!busy&&seekTarget!==null){
        const t=seekTarget;seekTarget=null;
        await moveTo(video,t);
        if(!closed&&!busy&&seekTarget===null)display(t);
      }
    }catch(e){if(!closed&&!busy)alertMsg(e)}
    finally{seeking=false;if(!closed&&!busy)play.disabled=false}
  }
  function showAtCut(){
    halt();
    lastFrom=from.value;lastTo=to.value;
    change.value=seconds(Number(slider.value));
    slider.setAttribute('aria-valuetext',change.value+' 秒');
    slider.style.setProperty('--position',(100*Number(slider.value)/(row.end-row.start))+'%');
    play.disabled=!!video;
    still(proposal().at);
  }
  function reset(){
    halt();seekTarget=null;
    index=Number(pick.value);row=film.lines[index];
    const n=row.end-row.start;
    controls.hidden=n<2;tiny.hidden=!controls.hidden;
    if(controls.hidden)return;
    const d=draft.changes.get(index);
    from.value=d?.from||shots[index];
    to.value=d?.to||(from.value==='L'?'R':from.value==='R'?'L':row.side);
    slider.min=1;slider.max=n-1;change.max=seconds(n-1);slider.value=d?d.at-row.start:Math.round(n/2);
    length.textContent=seconds(n)+' 秒';
    clear.hidden=!d;
    line.textContent=nameOf(film,row.side)+'说　'+row.text;
    showAtCut();
  }
  async function toggle(){
    if(busy){showAtCut();return}
    busy=true;play.disabled=true;seekTarget=null;
    const id=++epoch;
    const valid=()=>!closed&&id===epoch;
    try{
      if(video){
        await moveTo(video,row.start);
        if(!valid())return;
        await video.play();
      }
      if(!valid())return;
      play.disabled=false;play.replaceChildren('停在切点');
      const start=performance.now();
      const tick=()=>{
        if(!valid())return;
        const t=video?video.currentTime*1000:row.start+performance.now()-start;
        if(t>=row.end||video?.ended){showAtCut();return}
        display(Math.max(t,row.start));loop=requestAnimationFrame(tick);
      };
      tick();
    }catch(e){if(valid()){halt();alertMsg(e)}}
  }
  slider.oninput=showAtCut;
  change.onchange=()=>{
    if(Number.isFinite(change.valueAsNumber))slider.value=Math.round(change.valueAsNumber*1000);
    showAtCut();
  };
  change.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();change.blur()}};
  pick.onchange=reset;
  from.onchange=()=>{if(from.value===to.value)to.value=lastFrom;showAtCut()};
  to.onchange=()=>{if(to.value===from.value)from.value=lastTo;showAtCut()};
  pick.value=String(draft.line);reset();
  return ()=>{
    closed=true;halt();
    if(video){video.removeAttribute('src');video.load()}
  };
}
