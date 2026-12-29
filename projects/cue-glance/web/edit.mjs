// All time spans are half-open integral milliseconds in the source timebase.
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const sides=['L','R'],cameras=['L','R','W'];
export const camName={L:'左边',R:'右边',W:'双人'};
export const DRAFT='yuguang.project.v1';
const int=Number.isInteger;
const check=(ok,message='这份文件里的镜头时间不完整，请换用原始导出文件。')=>{if(!ok)throw Error(message)};
const round=n=>Math.round(n*1000)/1000;
export function defaultFrame(){
  return {L:{w:.5,x:0,y:.5},R:{w:.5,x:0,y:.5}};
}
export function frameByFace(rows,items,aspect){
  const frame=defaultFrame();
  for(const side of sides){
    const wanted=items.filter(i=>i.side===side);
    const near=rows.filter(r=>r[side]&&wanted.some(i=>Math.abs(i.t-r.t)<650)).map(r=>r[side]);
    const found=near.length>=3?near:rows.flatMap(r=>r[side]?[r[side]]:[]);
    if(!found.length)continue;
    const median=k=>found.map(f=>f[k]).sort((a,b)=>a-b)[Math.floor(found.length*.5)];
    const height=median('h');
    const w=clamp(Math.max(.5,1.29*height*(16/9)/aspect),.5,.72);
    const center=side==='L'?.25:.75;
    const yspan=Math.min(1,w*aspect/(16/9));
    const x=clamp(median('cx')*.5+(side==='L'?0:.5),w*.5,1-w*.5)-center;
    const y=yspan>=.99?.5:clamp((median('cy')-.55*yspan)/(1-yspan),0,1);
    frame[side]={w:round(w),x:round(clamp(x,-.18,.18)),y:round(y)};
  }
  return frame;
}
export function cleanFrame(f){
  const out={};
  for(const id of sides){
    const p=f?.[id];
    check(p&&[p.w,p.x,p.y].every(Number.isFinite)&&p.w>=.34&&p.w<=1&&Math.abs(p.x)<=.18&&p.y>=0&&p.y<=1,'裁切范围超出了画面。');
    out[id]={w:p.w,x:p.x,y:p.y};
  }
  return out;
}
export function single(duration,shot='W',frame=defaultFrame()){
  return {format:'bieqie.cuts.v1',duration_ms:duration,canvas:[1280,720],frame:cleanFrame(frame),
    clips:[{start_ms:0,end_ms:duration,shot}]};
}
export function checkPlan(plan,duration){
  check(plan?.format==='bieqie.cuts.v1','请选《别切》或《余光》导出的 .cuts.json，或一份余光草稿。');
  const d=plan.duration_ms;
  check(int(d)&&d>0&&d<=600000&&Math.abs(d-duration)<=80,'剪法和视频时长不同。请确认选的是同一段原片。');
  check(Array.isArray(plan.clips)&&plan.clips.length>0&&plan.clips.length<=1201);
  let edge=0;
  const clips=plan.clips.map(({start_ms,end_ms,shot})=>{
    check(start_ms===edge&&int(end_ms)&&end_ms>edge&&end_ms<=d&&cameras.includes(shot));
    edge=end_ms;return {start_ms,end_ms,shot};
  });
  check(edge===d&&clips.at(-1).start_ms<duration);
  clips.at(-1).end_ms=duration;
  return {...single(duration,'W',plan.frame),frame:cleanFrame(plan.frame),clips};
}
export function at(plan,ms){
  let a=0,b=plan.clips.length;
  while(a+1<b){
    const mid=(a+b)>>1;
    if(plan.clips[mid].start_ms<=ms)a=mid;
    else b=mid;
  }
  return plan.clips[a].shot;
}
export function hidden(plan,item){
  const c=at(plan,item.t);
  return c!=='W'&&c!==item.side;
}
export function checkPiece(piece,duration){
  const {from,to,side}=piece;
  check(int(from)&&int(to)&&from>=0&&to<=duration&&to-from>=240&&sides.includes(side),'特写至少留 0.24 秒，起止点都要在原片内。');
  return {from,to,side};
}
export function conflict(p,q){return p.from<q.to&&q.from<p.to&&p.id!==q.id}
export function overlay(plan,pieces){
  // Outside a selected window, recover the camera at the *current* source
  // instant. The cut that predated the insert might have ended in the meantime.
  if(!pieces.length)return checkPlan(plan,plan.duration_ms);
  const extra=pieces.map(p=>checkPiece(p,plan.duration_ms)).sort((a,b)=>a.from-b.from);
  check(extra.every((e,i)=>!i||e.from>=extra[i-1].to),'两段特写压在一起了。缩短一段，或先撤下另一段。');
  const points=[...new Set([0,plan.duration_ms,...plan.clips.map(c=>c.start_ms),...extra.flatMap(p=>[p.from,p.to])])].sort((a,b)=>a-b);
  const clips=[];
  let n=0;
  for(let i=0;i<points.length-1;i++){
    const start_ms=points[i],end_ms=points[i+1];
    while(n<extra.length&&extra[n].to<=start_ms)n++;
    const shot=n<extra.length&&extra[n].from<=start_ms?extra[n].side:at(plan,start_ms);
    if(clips.at(-1)?.shot===shot)clips.at(-1).end_ms=end_ms;
    else clips.push({start_ms,end_ms,shot});
  }
  check(clips.length<=1201,'已经超过《别切》的 1,201 段上限，请减少几处特写。');
  return {...plan,clips};
}
export function cropRect(width,height,shot,framing){
  const opts=shot==='W'?{w:1,x:0,y:.5}:framing[shot];
  const center=shot==='W'?.5:shot==='L'?.25:.75;
  const w=Math.min(height*(16/9),opts.w*width),h=w*(9/16);
  return [clamp((center+opts.x)*width-w*.5,0,width-w),(height-h)*opts.y,w,h];
}
export function draw(ctx,image,shot,framing){
  const w=image.videoWidth||image.displayWidth||image.width;
  const h=image.videoHeight||image.displayHeight||image.height;
  if(!w||!h)return;
  ctx.drawImage(image,...cropRect(w,h,shot,framing),0,0,ctx.canvas.width,ctx.canvas.height);
}
export function time(ms,digits=1){
  const full=Math.max(0,Math.round(ms));
  const pad=x=>String(x).padStart(2,'0');
  return pad(Math.floor(full/60000))+':'+pad(Math.floor(full%60000/1000))+(digits>0?'.'+String(full%1000).padStart(3,'0').slice(0,digits):'');
}
export function markers(pieces){
  const srt=t=>'00:'+time(t,3).replace('.',',');
  return [...pieces].sort((a,b)=>a.from-b.from).map((p,i)=>
    (i+1)+'\r\n'+srt(p.from)+' --> '+srt(p.to)+'\r\n'+camName[p.side]+'特写\r\n').join('\r\n');
}
export function addInfo(rows,items){
  // A mouth opening changes the lip gap. It does not identify the speaker.
  return items.map(p=>{
    const near=rows.filter(r=>Math.abs(r.t-p.t)<=750);
    const lips=near.flatMap(row=>row[p.side]?[row[p.side].mouth]:[]).sort((a,b)=>a-b);
    const enough=lips.length>=Math.max(5,.75*near.length);
    const quiet=enough&&lips.at(-1)-lips[0]<.038&&lips[Math.floor(lips.length/2)]<.028;
    return {...p,quiet:enough?quiet:null,origin:p.side,status:'open'};
  });
}
export function newPiece(items,t,duration,side='L'){
  const id='m'+(items.filter(p=>p.manual).length+1);
  return {id,t,side,origin:side,manual:true,status:'open',quiet:null,from:Math.max(0,t-500),to:Math.min(t+720,duration)};
}

// A transparent baseline for transcripts. Only explicit L/R labels are
// treated as sides. Speaker names and the words themselves carry no inference.
export function linePiece(line,items,base){
  const {a,b,body}=line,end=base.duration_ms,t=Math.floor((a+b)/2);
  const mark=body.match(/^\s*[\[【(（](左|右|L|R)(?:边|側|侧)?[\]】)）]/i)?.[1]?.toUpperCase();
  const side=mark?(['左','L'].includes(mark)?'L':'R'):(at(base,t)==='L'?'R':'L');
  const item=newPiece(items,t,end,side);
  item.from=clamp(a-220,0,end-240);
  item.to=clamp(Math.max(b+360,item.from+1120),item.from+240,end);
  return item;
}

export async function videoKey(file){
  // A draft stores no filename, screenshot, voice, biometric embedding or source.
  const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
  return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export function dumpProject(key,base,items){
  return {format:DRAFT,source_sha256:key,base,items};
}
export function parseProject(obj,key,duration){
  check(obj?.format===DRAFT&&obj.source_sha256===key,'这份草稿对应另一条视频。请先打开保存时用的原片。');
  const base=checkPlan(obj.base,duration);
  check(Array.isArray(obj.items)&&obj.items.length<=550);
  const ids=new Set();
  const items=obj.items.map(p=>{
    check(p&&typeof p.id==='string'&&/^[pm][0-9]{1,4}$/.test(p.id)&&!ids.has(p.id)&&sides.includes(p.origin));
    ids.add(p.id);
    check(['open','keep','skip'].includes(p.status)&&int(p.t)&&p.t>=0&&p.t<=duration);
    const q={...checkPiece(p,duration),id:p.id,t:p.t,origin:p.origin,status:p.status,
      manual:!!p.manual,repeat:!!p.repeat,quiet:typeof p.quiet==='boolean'?p.quiet:null};
    for(const k of ['tilt','drop'])if(Number.isFinite(p[k])&&Math.abs(p[k])<=180)q[k]=p[k];
    return q;
  });
  overlay(base,items.filter(p=>p.status==='keep'));
  return {base,items};
}

