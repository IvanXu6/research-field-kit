const icons={
  play:'M7 5v14l12-7Z',pause:'M8 5v14M16 5v14',
  back:'M19 12H5m6-6-6 6 6 6',right:'M5 12h14m-6-6 6 6-6 6',
  down:'M6 9l6 6 6-6',plus:'M5 12h14M12 5v14',x:'M6 6l12 12M6 18 18 6',
  help:'M9 9a3 3 0 1 1 4 2.8c-1 .4-1 1.2-1 2.2m0 3h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z',
  power:'M12 2v9M6 5a9 9 0 1 0 12 0',
  upload:'M12 16V3M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  download:'M12 3v13M7 11l5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  focus:'M9 4H5a1 1 0 0 0-1 1v4m0 6v4a1 1 0 0 0 1 1h4m6 0h4a1 1 0 0 0 1-1v-4m0-6V5a1 1 0 0 0-1-1h-4M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  shield:'M12 3 4 6v6c0 5 5 8 8 9 3-1 8-4 8-9V6ZM9 12l2 2 4-4',
  folder:'M3 18V6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v1M3 18l2-7h17l-2 8a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2',
  undo:'M3 10h11a6 6 0 0 1 0 12h-3M3 10 9 4M3 10l6 6',
  trim:'M10 8 20 3M10 16l10 5M3 6a3 3 0 1 1 6 0 3 3 0 1 1-6 0M3 18a3 3 0 1 1 6 0 3 3 0 1 1-6 0M8 16l5-4M8 8l8 6',
  sound:'M3 9v6h4l5 4V5L7 9ZM16 9q3 3 0 6m3-9q6 6 0 12',
  mute:'M3 9v6h4l5 4V5L7 9ZM16 10l5 5M21 10l-5 5',
  repeat:'M4 10a8 8 0 1 1 1 7M4 4v6h6M11 9v6l5-3Z',
  check:'M4 12l5 5L20 6',
  text:'M3 5h18v14H3ZM7 10h4m3 0h3M7 14h10',
  film:'M3 4h18v16H3ZM7 4v16m10 0V4M3 9h4m10 0h4M3 15h4m10 0h4',
  screen:'M3 4h18v14H3ZM9 21h6M10 8v6l5-3Z'
};
export const el=id=>document.getElementById(id);
export function icon(key){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  for(const [name,value] of Object.entries({viewBox:'0 0 24 24',fill:key==='play'?'currentColor':'none',stroke:'currentColor',
      'stroke-width':key==='pause'?3:1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(name,value);
  p.setAttribute('d',icons[key]);svg.append(p);return svg;
}
export function decorate(){
  document.querySelectorAll('[data-i]').forEach(n=>n.replaceWith(icon(n.dataset.i)));
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  for(const d of document.querySelectorAll('dialog')){
    d.addEventListener('click',e=>{
      if(e.target!==d||d.dataset.busy)return;
      const r=d.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
    });
  }
}
export const put=(id,str)=>{el(id).textContent=str};
export const show=(id,on)=>{el(id).hidden=!on};
export const pressed=(id,on)=>el(id).setAttribute('aria-pressed',String(on));
export function replaceIcon(id,key){
  const n=el(id),old=n.querySelector('svg');
  if(old)old.replaceWith(icon(key));else n.prepend(icon(key));
}
export function textNode(tag,content,cls=''){
  const n=document.createElement(tag);n.textContent=content;n.className=cls;return n;
}
let noticeTimer;
export function notify(text,ms=3400){
  clearTimeout(noticeTimer);put('toast',text);show('toast',!!text);
  if(text)noticeTimer=setTimeout(()=>show('toast',false),ms);
}
export function ask(title,message,action){
  return new Promise(ok=>{
    const d=el('message');
    put('msgTitle',title);put('msgText',message);put('yes',action||'知道了');
    show('no',!!action);
    d.returnValue='';d.showModal();
    el('no').onclick=()=>d.close('no');el('yes').onclick=()=>d.close('yes');
    d.onclose=()=>ok(d.returnValue==='yes');
  });
}
export function pickFile(id,fn){
  const input=el(id);
  input.onchange=async()=>{
    const files=[...input.files];
    input.value='';
    if(files.length)await fn(files[0],files);
  };
  input.click();
}

function stamp(s){
  const m=s.match(/^(?:(\d{1,2}):)?(\d\d):(\d\d)[,.](\d{1,3})$/);
  if(!m||+m[2]>=60||+m[3]>=60)return NaN;
  return ((Number(m[1]||0)*60+Number(m[2]))*60+Number(m[3]))*1000+Number(m[4].padEnd(3,'0'));
}
export function captions(text,duration){
  const rows=[];
  for(const block of text.replace(/^\uFEFF/,'').replace(/\r/g,'').trim().split(/\n[ \t]*\n+/)){
    const lines=block.trim().split('\n'),i=lines.findIndex(s=>s.includes('-->'));
    if(i<0)continue;
    const [a,b]=lines[i].split('-->').map(s=>stamp(s.trim().split(/\s+/)[0]));
    const body=lines.slice(i+1).join(' ').replace(/<[^>]{0,128}>/g,'').trim();
    if(body&&a>=0&&b>a&&a<duration&&rows.length<2000)rows.push({a,b:Math.min(duration,b),body:body.slice(0,320)});
  }
  if(!rows.length)throw Error('没找到落在这段视频里的字幕。请检查时间和 UTF-8 编码。');
  return rows.sort((a,b)=>a.a-b.a);
}
export function timeline(rows,items,base,duration){
  const c=el('signal'),g=c.getContext('2d'),w=c.width,h=c.height;
  g.clearRect(0,0,w,h);
  g.fillStyle='#2f463d';g.fillRect(0,h/2-1,w,2);
  if(!rows.length)return;
  // Upper track is left, lower track is right. Gaps are missed detections.
  for(const [id,dir] of [['L',-1],['R',1]]){
    const bars=new Float32Array(Math.floor(w/4));
    rows.forEach((r,i)=>{
      const a=r[id],b=rows[i-1]?.[id];
      if(!a||!b||r.t-rows[i-1].t>250)return;
      const j=Math.floor(r.t/duration*bars.length);
      bars[j]=Math.max(bars[j]||0,3+Math.min(22,270*Math.abs(a.y-b.y)/Math.max(a.h,.1)));
    });
    g.fillStyle=dir<0?'#91bca7':'#72958c';
    bars.forEach((v,i)=>{if(v)g.fillRect(i*4,h/2+dir*2,2.3,v*dir)});
  }
  for(const s of base.clips)if(s.shot!=='W'){
    g.fillStyle='#deedda8a';g.fillRect(s.start_ms*w/duration,s.shot==='L'?0:h-2,(s.end_ms-s.start_ms)*w/duration,2);
  }
}

