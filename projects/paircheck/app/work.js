/* Same sampling geometry and exactly the same matcher for browser and terminal. */
(function(g){
'use strict';
const MatchBoard=typeof module==='undefined'?g.MatchBoard:require('./core.js');
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function grid(corners,rows,cols) {
  if(rows*cols>144||rows<2||cols<2||![rows,cols].every(Number.isInteger))throw Error('行列都至少为 2，总格数最多 144。');
  if(corners.length!==4)throw Error('请按顺时针点齐四角。');
  for(let i=0;i<4;i++){
    const [a,b]=corners[i],[c,d]=corners[(i+1)%4],[e,f]=corners[(i+2)%4];
    if((c-a)*(f-b)-(d-b)*(e-a)<1e-6)throw Error('四角顺序有误。请从左上开始，向右顺时针点。');
  }
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=corners;
  const a=x1-x2,b=x3-x2,c=x0-x1+x2-x3,d=y1-y2,e=y3-y2,f=y0-y1+y2-y3;
  const g=(c*e-b*f)/(a*e-b*d),h=(a*f-c*d)/(a*e-b*d);
  return Array.from({length:rows*cols},(_,i)=>{
    const u=i%cols/(cols-1),v=Math.floor(i/cols)/(rows-1);
    const p=(1+g)*u,q=(1+h)*v,w=1+g*u+h*v;
    return [(x0*(1-u-v)+x1*p+x3*q)/w,(y0*(1-u-v)+y1*p+y3*q)/w];
  });
}
function automatic(photo,pts) {
  let min=Infinity;
  const w=photo.canvas.width,h=photo.canvas.height;
  pts.forEach(([x,y],i)=>pts.slice(i+1).forEach(([a,b])=>min=Math.min(min,Math.hypot(w*(x-a),h*(y-b)))));
  if(min<5)throw Error('有两个点挨得太近。请放大检查或用更清晰的照片。');
  return min*.14/Math.min(w,h);
}
function sample(p) {
  const c=p.canvas,w=c.width,h=c.height;
  const rad=p.radius*Math.min(w,h);
  return p.pos.map(([u,v])=>{
    const x=u*w,y=v*h,R=rad*3;
    const a=clamp(Math.floor(x-R)-1,0,w-1),b=clamp(Math.floor(y-R)-1,0,h-1);
    const ww=Math.min(w,Math.floor(x+R)+2)-a,hh=Math.min(h,Math.floor(y+R)+2)-b;
    const pixels=p.read(a,b,ww,hh);
    const portion=(n,step)=>{
      const arr=[];
      for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){
        const xx=clamp(Math.floor(x+step*j+1e-6)-a,0,ww-1);
        const yy=clamp(Math.floor(y+step*i+1e-6)-b,0,hh-1);
        const k=(yy*ww+xx)*4;arr.push([pixels[k],pixels[k+1],pixels[k+2]]);
      }
      return arr;
    };
    return MatchBoard.describe(portion(3,rad/3),portion(12,R/12));
  });
}
function analysis(photos) {
  const readings=photos.map(sample),rgb=readings.map(ar=>ar.map(s=>s.central));
  const flat=MatchBoard.flat(...rgb);
  const texture=MatchBoard.texture(...readings);
  return {flat,texture,rgb,readings};
}
const VERSION='1.0.2';
const LABEL={todo:'未核对',yes:'确认建议',no:'顺序未变',other:'另有换位',unsure:'仍有疑问'};
const MAX_FILE=128*1024*1024;
function expect(ok,message){if(!ok)throw Error(message)}
function text(v,limit,key){
  expect(typeof v==='string'&&v.length<=limit&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v),key+' 格式有误或过长');
  return v;
}
function object(v,key){
  expect(v&&typeof v==='object'&&!Array.isArray(v),key+' 必须是对象');
  return v;
}
function slot(v,n){
  expect(Number.isInteger(v)&&v>0&&v<=n,'位置编号必须在 1 至 '+n+' 之间');
  return v;
}
function indices(arr,n,limit,key){
  expect(Array.isArray(arr)&&arr.length<=limit,key+' 数量有误');
  return arr.map(v=>slot(v,n));
}
function review(input,n){
  const r=object(input??{},'review'), state=r.state??'todo';
  expect(typeof state==='string'&&Object.hasOwn(LABEL,state),'未识别的复核状态');
  const pairs=r.pairs??[];
  expect(Array.isArray(pairs)&&pairs.length<=2&&
      (['other','yes'].includes(state)?pairs.length>0:pairs.length===0),'复核状态与位置对不符');
  const checked=pairs.map(v=>{
    const p=indices(v,n,2,'复核位置');
    expect(p.length===2,'每对须有两个位置');
    return p;
  });
  expect(new Set(checked.flat()).size===checked.length*2,'两处不能重复');
  return {state,pairs:checked,flags:[...new Set(indices(r.flags??[],n,n,'疑问位置'))],memo:text(r.memo??'',400,'备注')};
}
function lookup(raw,n){
  const r=object(raw??{},'lookup');
  const limit=r.limit??12;
  expect(Number.isInteger(limit)&&limit>=0&&limit<=128,'明暗容差须在 0 至 128 之间');
  const known=r.known??[];
  expect(Array.isArray(known)&&known.length<=n,'背签数量有误');
  const values=known.map(k=>{
    const p=indices(k,n,2,'背签');
    expect(p.length===2,'背签需要当前位置和原位两个编号');return p;
  });
  expect(new Set(values.map(p=>p[0])).size===values.length,'同一位置不可重复登记背签');
  return {limit,known:values};
}
function geometry(raw){
  const t=object(raw,'layout'), type=t.type;
  expect(type==='grid'||type==='free','layout.type 必须为 grid 或 free');
  const out={type};
  if(type==='grid'){
    expect([t.rows,t.cols].every(v=>Number.isInteger(v)&&v>=2)&&t.rows*t.cols<=144,'格子至少 2 行、2 列，合计最多 144 格。');
    out.rows=t.rows;out.cols=t.cols;
  }
  function readPoints(r,name){
    object(r,name);
    const key=type==='grid'?'corners':'points';
    const points=r[key];
    expect(Array.isArray(points)&&points.length>=4&&points.length<=(type==='grid'?4:144),name+'.'+key+' 数量有误');
    const v=points.map(pt=>{
      expect(Array.isArray(pt)&&pt.length===2&&pt.every(q=>Number.isFinite(q)&&q>=0&&q<=1),name+' 每个坐标需要在 0 到 1 之间。');
      return pt.slice();
    });
    if(type==='grid')grid(v,t.rows,t.cols);
    const field={[key]:v};
    if(r.radius!=null){
      expect(Number.isFinite(r.radius)&&r.radius>0&&r.radius<=.5,name+' 取样半径应在 (0, 0.5] 内');
      field.radius=r.radius;
    }
    return field;
  }
  out.reference=readPoints(t.reference,'reference');
  out.target=readPoints(t.target,'target');
  if(type==='free')expect(out.reference.points.length===out.target.points.length,'两张图的取样点数量不同。');
  return out;
}
function rawPhoto(shot){
  const img=object(shot,'photo');
  const {width,height,png}=img;
  expect([width,height].every(v=>Number.isInteger(v)&&v>=36&&v<=4096)&&width*height<=9400000,'照片超出大小限制，请缩小后重试。');
  expect(typeof png==='string'&&png.startsWith('iVBORw0KGgo')&&png.length<56*1024*1024&&png.length%4===0&&!/[^A-Za-z0-9+/=]/.test(png),'工作单的 PNG 内容有误。');
  const prefix=atob(png.slice(0,44)),dv=new DataView(Uint8Array.from(prefix,ch=>ch.charCodeAt(0)).buffer);
  expect(dv.getUint32(8)===13&&dv.getUint32(12)===0x49484452&&dv.getUint32(16)===width&&dv.getUint32(20)===height,'照片尺寸与工作单不符');
  return {width,height,png};
}
function roundRecord(input,readPhoto=rawPhoto) {
  const v=object(input,'round'), layout=geometry(v.layout),mode=v.mode??'flat';
  const n=layout.type==='grid'?layout.rows*layout.cols:layout.reference.points.length;
  expect(['flat','pattern'].includes(mode),'mode 必须为 flat 或 pattern');
  const label=text(v.label??'',60,'轮次名');
  return {label,mode,layout,synthetic:v.synthetic===true,target:readPhoto(v.target),review:review(v.review,n),lookup:lookup(v.lookup,n),reused:v.reused===true};
}
function normalize(source,{input=false}={}) {
  const raw=object(source,'work'),format=input?'paircheck/input-1':'paircheck/work-1';
  expect(raw.format===format,input?'输入清单需要 paircheck/input-1。':'需要完整的 PairCheck 工作单。摘要和旧版读数不含可恢复的照片。');
  const name=text(raw.name,80,'工作单名称').trim();
  expect(name,'请给工作单命名。');
  expect(Array.isArray(raw.rounds)&&raw.rounds.length>0&&raw.rounds.length<=60,'工作单须含 1 到 60 次核对。');
  const read=input?v=>text(v,512,'照片路径'):rawPhoto;
  const reference=read(raw.reference);
  const rounds=raw.rounds.map((r,i)=>{
    try{return roundRecord(r,read)}
    catch(e){throw Error('第 '+(i+1)+' 次 · '+e.message)}
  });
  return {format,name,reference,rounds};
}
function photoWithMarks(photo,layout,role){
  const field=layout[role],corners=field.corners;
  const pos=corners?grid(corners,layout.rows,layout.cols):field.points;
  const fallback=automatic(photo,pos),radius=field.radius??fallback;
  return {...photo,pos,corners,radius};
}
function selected(result,mode){
  const original=mode==='flat'?result.flat.gate:result.texture;
  const candidate=original.show.map(k=>result.flat.list[k]);
  const alias=mode==='flat'&&candidate.some(pair=>pair.some(index=>result.rgb.some(board=>
    board.some((v,j)=>j!==index&&v.every((x,c)=>x===board[index][c])))));
  const g=alias?{...original,ask:false,show:[],state:'review'}:original;
  return {g,pairs:alias?[]:candidate,conflict:result.texture.k!==result.flat.gate.k};
}
function toOne(pairs){return pairs.map(p=>p.map(v=>v+1))}
function toZero(pairs){return pairs.map(p=>p.map(v=>v-1))}
function id(pair){return pair.slice().sort((x,y)=>x-y).join('-')}
function samePairs(x,y){return x.map(id).sort().join(',')===y.map(id).sort().join(',')}
function describeDecision(result,round){
  const {g,pairs,conflict}=selected(result,round.mode),one=toOne(pairs);
  const repeated=result.rgb.some(items=>new Set(items.map(v=>v.join(','))).size!==items.length);
  const flat=round.mode==='flat', reviewer=round.review;
  let envelope=null;
  if(flat){
    const {limit,known}=round.lookup;
    const options=MatchBoard.options(MatchBoard.envelope(...result.rgb),limit,toZero(known));
    const {choices,pos,top,counts,common}=options;
    envelope={tolerance:limit,known,remaining:pos.length,noSwapPossible:pos.includes(0),
      sharedSlot:common?top+1:null,inspect:pos.length>1?top+1:null,
      involved:pos.length>1?counts[top]:0,examplePairs:toOne(choices.filter(p=>p[0]>=0).slice(0,10))};
  }
  if(one.length>1)envelope=null;
  const mismatch=reviewer.state==='yes'&&!samePairs(one,reviewer.pairs);
  let next='核对实物编号';
  if(mismatch)next='人工记录和重算结果不一致，请复核';
  else if(flat&&repeated)next='存在相同颜色，核对背签';
  else if(!flat&&conflict)next='颜色与纹理意见不一，核对花纹和取样框';
  else if(!one.length&&envelope?.sharedSlot)next='检查第 '+envelope.sharedSlot+' 处背签';
  else if(one.length)next='逐对核实，保留原照片';
  else if(g.state==='review')next='检查点位与照明，再决定是否重拍';
  else next='没有明确的一对，近似物件请看背签';
  return {state:g.state,pairs:one,mode:round.mode,repeatColor:repeated,conflict,
    firstPairDistance:one.length?{before:[g.d0,g.d1],trial:[g.u,g.v]}:null,
    order:envelope,reviewDisagreesWithReplay:mismatch,next};
}
function inspect(work,i,photos){
  const r=work.rounds[i],result=analysis(photos),decision=describeDecision(result,r);
  return {round:i+1,label:r.label,reused:r.reused,synthetic:r.synthetic,layout:r.layout,decision,review:r.review,
    readings:photos.map((p,j)=>({width:p.canvas.width,height:p.canvas.height,radius:p.radius,
      positions:p.pos.map(([x,y],k)=>({slot:k+1,x,y,...result.readings[j][k]}))}))};
}
function csvCell(value){
  let s=String(value??'');
  if(/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
function table(report) {
  const header=['工作单','轮次','记录','标为合成样例','复用点位','模式','工具状态','建议核对','下一步','人工复核','人工认定位置','疑问位置','备注','背签读数','核对提示变化'];
  const line=v=>v.map(csvCell).join(',');
  const pairs=pp=>pp.map(p=>p.join('↔')).join(' / ');
  return '\ufeff'+[line(header),...report.rounds.map(r=>{
    const d=r.decision,v=r.review;
    return line([report.name,r.round,r.label,r.synthetic?'是':'未标注',r.reused?'是':'否',d.mode==='flat'?'纯色':'颜色与纹理',
      {quiet:'未见明确换位',review:'先复拍',pair:'一对',multiple:'两对'}[d.state],pairs(d.pairs),d.next,LABEL[v.state],
      pairs(v.pairs),v.flags.join('、'),v.memo,(d.order?.known??[]).map(k=>k.join('→')).join(' / '),
      d.reviewDisagreesWithReplay?'重算建议已变化':'']);
  })].join('\r\n')+'\r\n';
}
const api={VERSION,LABEL,MAX_FILE,grid,automatic,analysis,geometry,review,normalize,photoWithMarks,inspect,
  describeDecision,selected,samePairs,toZero,toOne,table};
g.PairWork=api;
if(typeof module!=='undefined')module.exports=api;
})(globalThis);
