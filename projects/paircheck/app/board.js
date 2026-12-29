'use strict';
const $=(s,el=document)=>el.querySelector(s);
const $$=(s,el=document)=>[...el.querySelectorAll(s)];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const safe=v=>String(v).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const symbols={
 plus:'M12 5v14M5 12h14', down:'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
 x:'M6 6l12 12M18 6 6 18',corners:'M8 3H3v5M16 3h5v5M3 16v5h5m8 0h5v-5M8 12h8m-4-4v8',
 eye:'M2 12Q12 -3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 help:'M21.5 12A9.5 9.5 0 1 1 2.5 12 9.5 9.5 0 1 1 21.5 12ZM9 9a3 3 0 1 1 4.4 2.7Q12 12.5 12 14M12 17v.1',
 check:'M4 12l5 5L20 6',swap:'M3 8h17l-4-4m5 12H4l4 4',arrow:'M4 12h16m-6-6 6 6-6 6',
 image:'M3 4h18v16H3zM3 17l5-5 4 4 4-5 5 6M11 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
 minus:'M5 12h14',redo:'M4 4v6h6m-6 0a8 8 0 1 1 1 7',file:'M6 3h8l5 5v13H6zM14 3v6h5M9 13h7m-7 4h5',
 scan:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M2 12h20'
};
const icon=id=>`<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${symbols[id]}"/></svg>`;
for(const e of $$('[data-icon]'))e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon));
let nt;
function toast(txt){
  $('#notice').hidden=false;$('#notice').textContent=txt;
  clearTimeout(nt);nt=setTimeout(()=>$('#notice').hidden=true,3200);
}
function modal(d,title,html){
  d.innerHTML=`<div class="dialogtop"><h2>${safe(title)}</h2><button aria-label="关闭" class="close plain">${icon('x')}</button></div>${html}`;
  d.setAttribute('aria-label',title);
  $('.close',d).onclick=()=>d.close();
  if(!d.open)d.showModal();d.scrollTop=0;
}
const {grid,automatic,analysis}=PairWork;
function canvas(w,h) {
  const c=document.createElement('canvas'); c.width=Math.round(w);c.height=Math.round(h);return c;
}
async function decode(src) {
  const img=new Image();img.src=src;
  try{await img.decode()}catch{throw Error('无法打开这张图。请先转成 JPG 或 PNG 再试。')}
  const w=img.naturalWidth,h=img.naturalHeight;
  if(Math.min(w,h)<36)throw Error('图片太小，请用原尺寸的照片。');
  const f=Math.min(1,4096/Math.max(w,h),Math.sqrt(9400000/(w*h)));
  if(Math.min(w,h)*f<36)throw Error('请先裁剪成长宽比较小的图像。');
  const c=canvas(Math.floor(w*f),Math.floor(h*f)),ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
  return {canvas:c,original:[w,h],pos:[],radius:null,read:(x,y,w,h)=>ctx.getImageData(x,y,w,h).data};
}
// The overview and all enlargements use the same browser canvas as the sampler.
function region(p,aspect) {
  const c=p.canvas,w=c.width,h=c.height;
  const xs=p.pos.map(a=>a[0]*w),ys=p.pos.map(a=>a[1]*h);
  const L=Math.min(...xs),R=Math.max(...xs),T=Math.min(...ys),B=Math.max(...ys);
  const size=Math.max(R-L,B-T,Math.min(w,h)*p.radius*7);
  const margin=Math.max(size*.23,Math.min(w,h)*p.radius*3.1);
  const x0=Math.max(0,L-margin),x1=Math.min(w,R+margin);
  const y0=Math.max(0,T-margin),y1=Math.min(h,B+margin);
  const rw=Math.max(x1-x0,(y1-y0)*aspect),rh=rw/aspect;
  return [rw>w?(w-rw)/2:clamp((x0+x1-rw)/2,0,w-rw),rh>h?(h-rh)/2:clamp((y0+y1-rh)/2,0,h-rh),rw,rh];
}
function drawImage(ctx,p,rect,x,y,w,h) {
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  ctx.fillStyle='#e8e9e4';ctx.fillRect(x,y,w,h);
  ctx.drawImage(p.canvas,...rect,x,y,w,h);ctx.restore();
}
function crop(p,i,scale=1) {
  const c=p.canvas,w=c.width,h=c.height,s=Math.min(w,h);
  const [x,y]=p.pos[i],l=clamp(p.radius*10*scale*s,10,s);
  return [clamp(x*w-l/2,0,w-l),clamp(y*h-l/2,0,h-l),l,l];
}
function fillThumb(el,p,i,zoom=1) {
  const ctx=el.getContext('2d');ctx.imageSmoothingQuality='high';
  drawImage(ctx,p,crop(p,i,zoom),0,0,el.width,el.height);
}
function sheet(side,p,arrows,marks) {
  const root=$('#side'+side);
  root.innerHTML=`<div class="phTop"><span><i>${side?'B':'A'}</i>${side?'待核照片':'参照照片'}</span><button class="original plain" aria-label="打开${side?'待核':'参照'}原图">${icon('expand')}原图</button></div><div class="surface"><canvas></canvas><div class="pins"></div></div>`;
  $('.original',root).onclick=()=>inspect(side);
  const area=$('.surface',root);
  const [w,h]=[area.clientWidth||370,area.clientHeight||410];
  const rc=region(p,w/h),c=$('canvas',root);
  c.width=Math.ceil(w*2.5);c.height=Math.ceil(h*2.5);
  const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';drawImage(ctx,p,rc,0,0,c.width,c.height);
  const at=([x,y])=>[(x*p.canvas.width-rc[0])/rc[2]*w,(y*p.canvas.height-rc[1])/rc[3]*h];
  const toLocal=([x,y])=>[(x*rc[2]+rc[0])/p.canvas.width,(y*rc[3]+rc[1])/p.canvas.height];
  if(marks){
    const compact=p.pos.length>12||w<265;
    p.pos.forEach((pt,i)=>{
      const [x,y]=at(pt),a=arrows.findIndex(pair=>pair.includes(i));
      const el=document.createElement('button');
      el.className='pin'+(a>=0?' selected a'+a:'')+(compact?' small':'');
      el.textContent=i+1;el.dataset.slot=i;
      el.setAttribute('aria-label',`${side?'待核':'参照'}第 ${i+1} 处，查看原图`);
      el.style.left=clamp(x,11,w-11)+'px';el.style.top=clamp(y,11,h-11)+'px';
      el.onclick=()=>inspect(side,i);
      $('.pins',root).append(el);
    });
  }
  c.onclick=e=>{
    const r=c.getBoundingClientRect(),pos=toLocal([(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]);
    inspect(side,null,pos);
  };
}
function inspect(side,i=null,pos=null) {
  const el=$('#lens'),n=current.photos[0].pos.length;
  modal(el,'查看原图',`<div class="lensbar">
    <div class="switch"><button id="lensA">参照</button><button id="lensB">待核</button></div>
    <select aria-label="定位到" id="seek"><option value="">整张照片</option>${Array.from({length:n},(_,j)=>`<option value="${j}">第 ${j+1} 处</option>`).join('')}</select>
    <div class="zoom"><button id="less" aria-label="缩小">${icon('minus')}</button><button id="more" aria-label="放大">${icon('plus')}</button></div>
  </div>
  <div id="look" tabindex="0"><div id="lookInner"></div></div>
  <div class="under"><span>拖动查看，← → 切换照片</span><button class="textbutton" id="showSample">隐藏取样框</button></div>`);
  const frame=$('#look'),inside=$('#lookInner');
  let zoom=1,visible=true;
  function draw(center,reset){
    const p=current.photos[side],c=p.canvas;
    const fit=Math.min(frame.clientWidth/c.width,frame.clientHeight/c.height);
    const unit=fit*Math.min(c.width,c.height);
    if(reset)zoom=i==null?(center?2.5:1):clamp(Math.min(frame.clientWidth,frame.clientHeight)/(unit*p.radius*15),1.4,24);
    const xy=center??(i==null?[.5,.5]:p.pos[i]);
    const w=c.width*fit*zoom,h=c.height*fit*zoom;
    inside.style.width=w+'px';inside.style.height=h+'px';
    inside.replaceChildren(c);
    const r=p.radius*Math.min(w,h)*(current.mode==='pattern'?3:1);
    if(visible)p.pos.forEach(([x,y],j)=>{
      const mark=document.createElement('div');
      mark.className='boxmark'+(j===i?' chosen':'');
      mark.style.cssText=`width:${r*2}px;height:${r*2}px;left:${x*100}%;top:${y*100}%`;
      mark.innerHTML=`<span>${j+1}</span>`;inside.append(mark);
    });
    frame.scrollLeft=xy[0]*w-frame.clientWidth/2;frame.scrollTop=xy[1]*h-frame.clientHeight/2;
    $('#seek').value=i==null?'':String(i);
    $('#lensA').setAttribute('aria-pressed',!side);$('#lensB').setAttribute('aria-pressed',!!side);
    $('#more').disabled=zoom>=24;$('#less').disabled=zoom<=1;
  }
  function center(){
    return [(frame.scrollLeft+frame.clientWidth/2)/Math.max(frame.clientWidth,inside.clientWidth),
            (frame.scrollTop+frame.clientHeight/2)/Math.max(frame.clientHeight,inside.clientHeight)];
  }
  $('#seek').onchange=e=>{i=e.target.value===''?null:+e.target.value;draw(null,true)};
  $('#lensA').onclick=()=>{side=0;draw(null,true)};$('#lensB').onclick=()=>{side=1;draw(null,true)};
  for(const k of ['more','less'])$('#'+k).onclick=()=>{const xy=center();zoom=clamp(zoom*(k==='more'?1.6:.625),1,24);draw(xy)};
  $('#showSample').onclick=e=>{visible=!visible;e.currentTarget.textContent=visible?'隐藏取样框':'显示取样框';draw(center())};
  el.onkeydown=e=>{if(e.target.tagName==='SELECT')return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();side=1-side;draw(null,true)}};
  let drag;
  frame.onpointerdown=e=>{if(e.pointerType==='mouse'){drag=[e.clientX+frame.scrollLeft,e.clientY+frame.scrollTop];frame.setPointerCapture(e.pointerId)}};
  frame.onpointermove=e=>{if(drag){frame.scrollLeft=drag[0]-e.clientX;frame.scrollTop=drag[1]-e.clientY}};
  frame.onlostpointercapture=()=>drag=null;
  el.onclose=()=>{inside.replaceChildren();el.onkeydown=null};
  draw(pos,true);
}
