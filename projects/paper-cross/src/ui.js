'use strict';
const $=id=>document.getElementById(id),kit=PaperCross;
const designs={pines:initialPines,peaks:initialPeaks,blank:{title:'我的纸样',height:90,slot:0,grid:true,
  pieces:['甲','乙'].map(name=>({name,profile:[[0,14,14],[25,17,17],[50,26,26],[75,18,18],[100,23,23]]}))}};
const clone=v=>JSON.parse(JSON.stringify(v));
let design=clone(designs.pines),side=0,index=3,drag=null,changes=[],theme="pines";
const current=()=>design.pieces[side],rows=()=>current().profile,row=()=>rows()[index];
function msg(s,bad=false,where='status'){
 $('status').classList.remove('error');$('saved').classList.remove('error');
 $(where).textContent=s;$(where).classList.toggle('error',bad);
}
function record(){
  const s={design:clone(design),side,index,theme};
  if(!changes.length||JSON.stringify(changes.at(-1).design)!==JSON.stringify(s.design))changes.push(s);
  if(changes.length>80)changes.shift();
  $('undo').disabled=false;
}
function preview(){
 const model=kit.design(design),m=model.size[side];
 $('preview').innerHTML=PaperDraw.render(model);
 $('measure').textContent='宽 '+(+m.widthMm.toFixed(2))+' × 高 '+design.height+' mm';
 const risk=model.margin<3;
 $('advice').textContent='两条缝各 '+Number(model.slitLength.toFixed(2))+' mm。'+(risk?'底脚窄或偏重，请固定底边。':'两片底边对齐后立在平面上。');
 $('advice').classList.toggle('error',risk);
}
function outline(){
  const x=85,H=design.height,top=58-H/2,paint=side?'#934830':'#1b635d';
  const toPoint=(i,k)=>[x+(k===1?-1:1)*rows()[i][k],top+rows()[i][0]*H/100];
  const y=top+row()[0]*H/100;
  const poly=rows().map((_,i)=>toPoint(i,1)).concat(rows().map((_,i)=>toPoint(i,2)).reverse());
  let s='<defs><pattern id="dots" patternUnits="userSpaceOnUse" x="0" y="'+top+'" width="5" height="5"><circle cx=".5" cy=".5" r=".23" fill="#cbbda5"/></pattern></defs><rect width="170" height="116" fill="url(#dots)"/>';
  s+='<path d="M8 '+top+'H162M8 '+(top+H)+'H162" stroke="#cfc8b8" stroke-width=".28" fill="none"/>';
  s+='<path d="'+PaperDraw.path(poly)+'" stroke-width=".53" stroke="'+paint+'" fill="'+paint+'" fill-opacity=".13" stroke-linejoin="round"/>';
  s+='<path d="M11 '+y+'H159M85 '+top+'V'+(top+H)+'" stroke="#a78f73" stroke-width=".35" stroke-dasharray="1 1"/>';
  s+='<path d="M85 '+(side?top:top+H)+'V58" fill="none" stroke="#bd572d" stroke-dasharray="1.6 1" stroke-width="'+Math.max(.6,design.slot)+'"/><circle cx="85" cy="58" r="1.05" fill="#aa4d26"/>';
  const order=rows().map((_,i)=>i).sort((a,b)=>Math.abs(y-toPoint(b,1)[1])-Math.abs(y-toPoint(a,1)[1]));
  for(const i of order)for(const k of [1,2]){
    const [cx,cy]=toPoint(i,k),on=i===index;
    const label=rows()[i][0]+'% 高度，'+(k===1?'左':'右')+'宽 '+rows()[i][k]+' 毫米';
    s+='<g class="handle" tabindex="0" role="slider" aria-valuemin="4" aria-valuemax="73" aria-valuenow="'+rows()[i][k]+'" aria-label="'+label+'" data-i="'+i+'" data-k="'+k+'" transform="translate('+cx+' '+cy+')">'+
        '<circle r="3.3" fill="transparent"/><circle r="'+(on?1.94:1.3)+'" fill="'+(on?paint:'#fffdf6')+'" stroke="'+(on?'#fffdf6':paint)+'" stroke-width=".55"/></g>';
  }
  $('shape').innerHTML=s;
}
function sync(){
 $('left').value=row()[1];$('right').value=row()[2];
 $('leftV').textContent=row()[1]+' mm';$('rightV').textContent=row()[2]+' mm';
 $('position').value=row()[0];$('position').disabled=index===0||index===rows().length-1;
 $('remove').disabled=$('position').disabled;
 $('add').disabled=rows().length===40;
 $('undo').disabled=!changes.length;
 outline();preview();
}
function refresh(){
 $('pieceA').setAttribute('aria-pressed',side===0);$('pieceB').setAttribute('aria-pressed',side===1);
 $('pieceName').value=current().name;
 $('title').value=design.title;$('height').value=design.height;$('slot').value=design.slot;
 $('grid').checked=design.grid;
 $('level').replaceChildren(...rows().map((r,j)=>new Option('第 '+(j+1)+' 层 · '+r[0]+'%',String(j))));
 $('level').value=index;
 sync();
}
function apply(next,hint,where='status'){
 try{
   const checked=kit.check(next);
   record();design=checked;index=Math.min(rows().length-1,index);
   refresh();msg(hint,false,where);
 }catch(e){refresh();msg(e.message,true,where);}
}
function width(k,raw){
 row()[k]=Math.min(73,Math.max(4,Math.round(raw*10)/10));sync();
}
function coordinate(e){
 const m=$('shape').getScreenCTM().inverse();
 return new DOMPoint(e.clientX,e.clientY).matrixTransform(m);
}
$('shape').addEventListener('pointerdown',e=>{
 const h=e.target.closest('.handle');if(!h||e.button!==0)return;
 e.preventDefault();index=Number(h.dataset.i);
 const k=Number(h.dataset.k),started=coordinate(e).x;
 drag={id:e.pointerId,k,started,value:row()[k],changed:false};
 $('shape').setPointerCapture(e.pointerId);$('level').value=index;sync();
});
$('shape').addEventListener('pointermove',e=>{
 if(!drag||drag.id!==e.pointerId)return;
 e.preventDefault();
 const dx=coordinate(e).x-drag.started;
 if(!drag.changed){if(Math.abs(dx)<.08)return;record();drag.changed=true;}
 width(drag.k,drag.value+(drag.k===1?-1:1)*dx);
});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])$('shape').addEventListener(ev,()=>{drag=null;});
$('shape').addEventListener('keydown',e=>{
 const h=e.target.closest('.handle');
 if(!h||!['ArrowLeft','ArrowRight','Enter',' '].includes(e.key))return;
 e.preventDefault();const k=Number(h.dataset.k);index=Number(h.dataset.i);$('level').value=index;
 if(e.key.startsWith('Arrow')){
   record();width(k,row()[k]+(e.key==='ArrowRight'?1:-1)*(k===1?-1:1)*(e.shiftKey?.1:1));
 }else sync();
 $('shape').querySelector('[data-i="'+index+'"][data-k="'+k+'"]').focus({preventScroll:true});
});
for(const [i,id] of ['left','right'].entries()){
 const range=$(id);
 range.onpointerdown=()=>record();
 range.onkeydown=e=>{if(e.key.startsWith('Arrow')||['Home','End','PageUp','PageDown'].includes(e.key))record();};
 range.oninput=()=>width(i+1,Number(range.value));
}
$('example').onchange=e=>{
 record();theme=e.target.value;design=clone(designs[theme]);side=0;index=Math.min(3,rows().length-2);refresh();
 msg('已换成新起点，可以撤销。');
};
for(const [k,id] of ['pieceA','pieceB'].entries())$(id).onclick=()=>{
 side=k;index=Math.min(index,rows().length-1);refresh();
 msg((k?'B 从顶端往下剪':'A 从底边往上剪')+'，到中点停。');
};
$('level').onchange=e=>{index=Number(e.target.value);sync();};
$('position').onchange=e=>{
 const v=clone(design);v.pieces[side].profile[index][0]=e.target.valueAsNumber;apply(v,'层高已更新。');
};
$('pieceName').onchange=e=>{const v=clone(design);v.pieces[side].name=e.target.value;apply(v,'片名已更新。');};
$('mirror').onclick=()=>{record();for(const r of rows())r[2]=r[1];sync();msg('已把当前片的左边复制到右边。');};
$('add').onclick=()=>{
 const a=rows();let j=Math.min(index,a.length-2);
 if(a[j+1][0]-a[j][0]<2)j=a.findIndex((r,i)=>i<a.length-1&&a[i+1][0]-r[0]>=2);
 if(j<0||a.length>=40)return msg('层间没有空间，请先挪动一层。',true);
 record();
 const middle=a[j].map((v,k)=>Math.round((v+a[j+1][k])*5)/10);
 middle[0]=a[j][0]+(a[j+1][0]-a[j][0])/2;
 a.splice(j+1,0,middle);index=j+1;refresh();msg('已加一层，拖动两侧圆点调整宽度。');
};
$('remove').onclick=()=>{
 if(index===0||index===rows().length-1)return;
 record();rows().splice(index,1);index--;refresh();msg('已删除，可撤销。');
};
$('undo').onclick=()=>{
 if(!changes.length)return;
 const prev=changes.pop();design=prev.design;side=prev.side;index=prev.index;theme=prev.theme;$('example').value=theme;
 refresh();msg('已恢复上一个版本。');
};
for(const id of ['title','height','slot','grid'])$(id).onchange=e=>{
 const v=clone(design);
 v[id]=id==='title'?e.target.value:id==='grid'?e.target.checked:e.target.valueAsNumber;
 apply(v,'纸样已更新。','saved');
};
$('open').onclick=()=>$('file').click();
$('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
   if(f.size>262144)throw Error('文件大于 256 KiB，请选择设计 JSON。');
   const obj=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(await f.arrayBuffer()));
   const next=kit.check(obj);
   record();side=0;index=0;design=next;theme="file";$("example").value=theme;refresh();msg('已导入「'+design.title+'」，需要时可以撤销。');
 }catch(err){msg(err instanceof SyntaxError?'无法读懂 JSON。请导入用「存设计」生成的文件。':err.message,true);}
 e.target.value='';
};
function download(name,text,type){
 const url=URL.createObjectURL(new Blob([text],{type}));
 const a=document.createElement('a');a.download=name;a.href=url;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),3000);
 msg('已请求下载 '+name+'，请查看下载列表。',false,'saved');
}
$('save').onclick=()=>download('design.json',JSON.stringify(design,null,2)+'\n','application/json');
$('download').onclick=()=>download('paper.svg',kit.svg(design),'image/svg+xml');
$('print').onclick=()=>window.print();
$('help').onclick=()=>$('tips').showModal();
document.querySelector('.close').onclick=()=>$('tips').close();
refresh();
