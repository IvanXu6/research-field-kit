/* Exports carry checked claims. Raw digits and every clause are available in JSON. */
(function(G){
'use strict';
const {$,show,close,E,I,active,live,failure,toast}=UI,R=Reason,A=ChartCheck;
const face='Microsoft YaHei',colors=['05796B','7164B5'],mime='application/vnd.openxmlformats-officedocument.presentationml.presentation';
const display=(t,size=22,weight=500)=>weight+' '+size+'px "Segoe UI","Microsoft YaHei","PingFang SC",sans-serif';
const measuring=document.createElement('canvas').getContext('2d');
function wrap(s,w,h,weight){
 const lines=[];let row='';
 measuring.font=display('',h,weight);
 const parts=s.match(/[A-Za-z0-9.%+\-]+|./gu)||[];
 for(const t of parts){
  const v=row+t;
  if(measuring.measureText(v).width>w&&row&&!/^[，。；,.、]/u.test(t)){lines.push(row.trim());row=t;}
  else row=v;
 }
 if(row.trim())lines.push(row.trim());
 return lines;
}
function fit(s,w,init,limit,weight=600){
 let size=init,lines=wrap(s,w,init,weight);
 while((lines.length>limit||lines.some(row=>measuring.measureText(row).width>w))&&size>17){size--;lines=wrap(s,w,size,weight)}
 return {size,lines,over:lines.length>limit||lines.some(row=>measuring.measureText(row).width>w)};
}
function titleFit(s){
 const text=s.replace(/\s*\n\s*/g,' ');
 const one=fit(text,1420,43,1,650);
 if(!one.over&&one.size>=34)return one;
 const two=fit(text,1420,40,2,650);
 if(two.lines.length===2&&!two.over){
   let best=Infinity;
   const parts=text.match(/[A-Za-z0-9.%+\-]+|./gu)||[];
   for(let i=1;i<parts.length;i++){
     if(/^[，。；,.、]/u.test(parts[i]))continue;
     const a=parts.slice(0,i).join('').trim(),b=parts.slice(i).join('').trim();
     const x=measuring.measureText(a).width,y=measuring.measureText(b).width;
     const cost=Math.abs(x-y)*.6+(/[，。；,.、]$/u.test(a)?0:150)+(x<y?85:0);
     if(Math.max(x,y)<=1420&&cost<best){two.lines=[a,b];best=cost;}
   }
 }
 return two;
}
function bundle(state){
 const {m,focus}=state,{data:d,z,x,hot,answer}=m;
 const pin=hot.size?m.pin:focus,v=x.items[pin];
 const [a,b]=R.fitPair(x,v);
 const pct=x.unit==='%',label=d.metric||'逐项比较',n=x.size+' '+(d.unit||'项');
 const summary=d.mixed?'不同指标分别比较，未合并均值。':'均值按全部 '+x.size+' 行等权计算。';
 const name=d.id?d.source.split(' · ')[0]+' · '+d.modes[d.which]:d.source;
 const from=d.id?'图与结论 · 练习用虚构数据':'本地材料 · '+(d.trace?.location||d.filename||'数据表');
 const sign=R.sign(v.sign);
 return {pin,v,a,b,pct,name,from,label,n,summary,sign,key:R.key(d,v),mode:m.safe?'核对后的句子':'仍需确认',
   avg:R.meanText(d,x),line:(d.kind==='line'||x.size>42),count:'高于 '+x.good+'　相同 '+x.tie+'　低于 '+x.bad,
   verdict:answer||z.raw,title:titleFit(answer||z.raw)};
}
function pngSVG(state){
 const {m}=state,{data:d,x,hot}=m,V=bundle(state);
 if(V.title.over)throw Error('句子太长，建议先拆成短句，或选完整记录。');
 const W=1600,H=900,side=1095,tx=side+40;
 const line=(y,x0=66,x1=1534)=>'<path d="M'+x0+' '+y+' H'+x1+'" stroke="#dbe5df" stroke-width="2"/>';
 const block=(x,y,w,h,color,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="#'+color+'" rx="'+r+'"/>';
 const words=(t,x,y,size=22,c='183932',b=500,end=false)=>'<text font-size="'+size+'" font-weight="'+b+'" x="'+x+'" y="'+y+'" fill="#'+c+'" text-anchor="'+(end?'end':'start')+'">'+E(t)+'</text>';
 const label=(s,y,c='61736a')=>words(s,tx,y,20,c,500);
 const fitWord=(s,x,y,w,fs=26,c='183932',b=650,end=false)=>{
  const t=fit(s,w,fs,1,b);
  if(t.over)throw Error('名称或数值较长，证据页放不下。请改用完整记录。');
  return words(s,x,y,t.size,c,b,end);
 };
 const chart=Drawing.drawing(d,x,V.pin,hot,966,416,{fs:19,top:51,bottom:49,stroke:3.8});
 if(chart.fragile)throw Error('显示精度不足。请导出完整记录。');
 const tone=hot.has(V.pin)?'AA3F19':'066955';
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'"><g font-family="Segoe UI, Microsoft YaHei, PingFang SC, sans-serif">';
 svg+=block(0,0,W,H,'FCFDFB')+block(65,46,12,34,'066955',4);
 svg+=words('图与结论',96,73,26,'124b40',650)+words('／   '+V.mode,249,73,21,'526b61');
 svg+=fitWord(V.name,1534,73,815,24,'537067',500,true);
 V.title.lines.forEach((t,j)=>svg+=words(t,65,(V.title.lines.length===1?176:146)+j*61,V.title.size,'142e29',660));
 svg+=line(247);
 svg+=fitWord(V.label,67,309,406,29,'193d35',650);
 const first=fit(d.a,235,22,1),last=fit(d.b,235,22,1);
 if(first.over||last.over)throw Error('系列名过长，建议使用简称或完整记录。');
 for(const [j,n] of [d.a,d.b].entries()){
  const x0=495+j*281;svg+=block(x0,291,17,17,colors[j],j?3:9)+words(n,x0+27,307,(j?last:first).size,colors[j],630);
 }
 svg+='<g transform="translate(60,338)">'+chart.svg+'</g>'+block(side,278,439,475,'EEF4EF',22);
 svg+=label('定位到',330)+fitWord(V.key,tx,381,366,35,tone);
 for(const [j,p] of [[0,d.a],[1,d.b]]){
    const y=430+j*45;
    svg+=fitWord(p,tx,y,184,22,colors[j],600)+fitWord(j?V.b:V.a,1490,y,161,25,colors[j],680,true);
 }
 svg+=line(509,tx,1490)+fitWord(d.a+' 与 '+d.b+' 逐项对照',tx,552,360,21,'61736a',500);
 svg+=fitWord(V.count,tx,596,364,25)+line(628,tx,1490);
 if(d.mixed)svg+=label('不同指标分别比较',686)+label('不合并均值',722);
 else svg+=label('算术平均',676)+fitWord(x.meanCollapsed?'按原值求和后 '+R.sign(x.meanSign):x.meanA+' '+R.sign(x.meanSign)+' '+x.meanB,tx,720,361,26);
 svg+=line(799)+fitWord(V.from,68,854,733,21,'52685f',500)+fitWord(V.summary+' 显示保留 '+x.places+' 位，按原值比较。',1533,854,715,21,'52685f',500,true);
 return svg+'</g></svg>';
}
async function png(state){
 const svg=pngSVG(state),url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
 try{
   const img=new Image();img.src=url;await img.decode();
   const c=document.createElement('canvas');c.width=1600;c.height=900;c.getContext('2d').drawImage(img,0,0);
   const rendered=await new Promise(ok=>c.toBlob(ok,'image/png'));if(!rendered)throw Error('浏览器未生成图片。请使用完整记录。');
   return rendered;
 }finally{URL.revokeObjectURL(url)}
}
function toNumber(val){
 const v=A.decimal(val);
 if(!v)return null;
 return Number(A.done(v.k,v.d+(v.percent?2:0)));
}
const fixGeneratedBook=G.fixGeneratedBook;
async function native(state){
 const PptxGenJS=await G.OfficeSetup.writer();
 const {m}=state,{data:d,x,hot,answer}=m,V=bundle(state);
 if(V.title.over||[d.a,d.b].some(k=>fit(k,216,21,1).over)||x.size>250||x.items.some(v=>[v.showA,v.showB].some(s=>s.length>14))){
    throw Error('这页放不下完整内容。可用短句、简称和 250 行以内的数据，或选完整记录。');
 }
 if(!m.safe||x.unknown)throw Error('还未得到可复核的整句，请先确认含义和缺失值。');
 const ppt=new PptxGenJS();ppt.layout='LAYOUT_WIDE';ppt.author='';ppt.company='';ppt.subject='本地逐项核对';ppt.title='图与结论 · '+V.name;
 ppt.theme={headFontFace:face,bodyFontFace:face,lang:'zh-CN'};
 const s=ppt.addSlide();s.background={color:'FCFDFB'};
 const rect=(x,y,w,h,color)=>s.addShape(ppt.ShapeType.rect,{x,y,w,h,fill:{color},line:{transparency:100}});
 function put(t,x,y,w,h,size=14,color='183932',bold=false,align='left',tag=''){
   s.addText(String(t),{x,y,w,h,fontFace:face,fontSize:size,color,bold,align,valign:'middle',margin:0,breakLine:false,paraSpaceAfter:0,paraSpaceBefore:0,fit:'shrink',objectName:tag||String(t).slice(0,36),lang:'zh-CN'});
 }
 rect(.56,.37,.09,.29,'066955');
 put('图与结论    /    核对后的句子',.78,.31,5.6,.39,13,'155746',true);
 put(V.name,6.58,.31,6.2,.38,13,'526b61',false,'right');
 put(answer,.55,.83,12.15,.99,Math.min(25,V.title.size*.51),'173A32',true,'left','已核对的结论');
 rect(.56,1.98,12.21,.012,'D6E3DA');
 put(V.label,.58,2.20,7.5,.34,16,'183932',true);
 const limits=Drawing.makeScale(x,!V.line);
 if(limits.fragile)throw Error('两数超出图表可用精度，请用完整记录。');
 const fmt=(x.places?'0.'+'0'.repeat(x.places):'0')+(V.pct?'%':'');
 const scale=V.pct?100:1;
 const series=['a','b'].map(q=>({name:d[q],labels:d.rows.map(v=>v.key),values:x.items.map(v=>toNumber(v[q]))}));
 const spec={x:.49,y:2.64,w:8.16,h:3.87,objectName:'比较数据',showValue:false,showTitle:false,showLegend:true,
    legendPos:'t',legendColor:'364B45',legendFontFace:face,legendFontSize:12,
    showCatName:false,showLabel:false,showMarker:true,lineDataSymbol:x.size>65?'none':'circle',lineDataSymbolSize:4,
    lineSize:2.15,lineSmooth:false,chartColors:colors,showCatAxisTitle:false,showValAxisTitle:false,
    catAxisLabelFontFace:face,catAxisLabelFontSize:9,catAxisLabelColor:'536C63',
    catAxisMajorTickMark:'none',catAxisLabelPos:'low',catAxisLabelFrequency:String(Math.max(1,Math.ceil(x.size/12))),
    catAxisLineColor:'D2DED6',catAxisLineShow:true,catAxisLineSize:.7,
    valAxisLabelFontFace:face,valAxisLabelFontSize:10,valAxisLabelColor:'536C63',
    valGridLine:{color:'DFE8E2',size:.8},valAxisMajorTickMark:'none',valAxisLineShow:false,
    valAxisLabelFormatCode:fmt,dataLabelFormatCode:fmt,valAxisMaxVal:limits.hi/scale,
    valAxisMinVal:limits.lo/scale,valAxisMajorUnit:limits.step/scale,
    ...(V.line?{}:{barDir:'col',barGrouping:'clustered',catAxisLabelFrequency:'1'})};
 s.addChart(V.line?ppt.ChartType.line:ppt.ChartType.bar,series,spec);
 rect(8.98,2.24,3.79,4.16,'EDF4EE');
 put('逐项查看',9.25,2.48,3.1,.25,11,'526B61');
 put(V.key,9.25,2.80,3.18,.46,19,hot.has(V.pin)?'AC431B':'005D4B',true);
 for(let j=0;j<2;j++){
  const y=3.32+j*.38;
  put(j?d.b:d.a,9.25,y,1.8,.32,12,colors[j],true);
  put(j?V.b:V.a,11.12,y,1.37,.32,13,colors[j],true,'right');
 }
 rect(9.25,4.22,3.22,.012,'D1DED5');
 put(d.a+' 与 '+d.b+' 逐项对照',9.25,4.43,3.21,.30,11,'526B61');
 put(V.count,9.25,4.81,3.21,.32,13,'183932',true);
 rect(9.25,5.31,3.22,.012,'D1DED5');
 put(d.mixed?'不同指标分别比较':'算术平均',9.25,5.51,3.21,.29,11,'526B61');
 put(d.mixed?'不合并均值':x.meanCollapsed?'按原值求和后 '+R.sign(x.meanSign):x.meanA+' '+R.sign(x.meanSign)+' '+x.meanB,9.25,5.85,3.21,.34,13,'183932',true);
 rect(.56,6.72,12.21,.012,'D6E3DA');
 put(V.from,.57,6.91,5.5,.3,10.5,'50675f');
 put(V.summary+' 按原值比较，图表可编辑。',6,6.91,6.75,.3,10.5,'50675f',false,'right');
 const data=await fixGeneratedBook(await ppt.write({outputType:'arraybuffer',compression:true}),fmt);
 const reproduced=await OfficeInput.presentation(data),chart=reproduced.charts[0];
 if(!chart||!chart.trace?.agreement||!chart.claims.includes(answer))throw Error('导出的图、工作簿和改句未通过回读。'+(reproduced.issues[0]||'请用图片或完整记录。'));
 const pair=Tables.pair(chart);
 const back=R.compute({...d,...pair,claim:answer,which:undefined},UI.model);
 if(!back.safe||back.answer!==answer||back.x.unit!==x.unit||back.x.size!==x.size||pair.a!==d.a||pair.b!==d.b||
    back.x.meanSign!==x.meanSign||back.x.items.some((v,i)=>v.key!==x.items[i].key||v.sign!==x.items[i].sign||
         v.showA!==x.items[i].showA||v.showB!==x.items[i].showB)){
   throw Error('Office 数值精度改变了图或结论。请用图片或完整记录。');
 }
 return new Blob([data],{type:mime});
}
function download(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.download=name;a.href=url;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function menu(){
 const state=active(),{m,origin,focus}=state;
 const {safe,data:d}=m;
 const items=[['pptx','可编辑的幻灯片','含原生图表。首次导出前请运行 npm run setup。'],['png','带标注的证据图','1600 × 900，适合贴进稿件或发给合作者。'],['json','完整核对记录','原值、例外、逐句判断、原文和复核结果。']];
 const info=bundle(state);
 const tag=show('导出核对结果','<div class="stack"><div class="prose">'+(safe?'<h3>'+E(m.answer)+'</h3><span class="note">图中定位到 '+E(info.key)+'。文件会另存，不改动原件。</span>':'<p>还有待确认的内容，可先保存原值和未决项。</p>')+'</div>'+
  items.filter(r=>safe||r[0]==='json').map(([k,h,p])=>'<button class="pick" data-format="'+k+'"><span class="tile">'+k.toUpperCase()+'</span><span class="fill"><b>'+h+'</b><small>'+p+'</small></span>'+I('save')+'</button>').join('')+
  '<div id="readErr" role="alert" class="warnbox" hidden></div><div class="note" role="status" id="status"></div></div>');
 const btn=[...$('dialogBody').querySelectorAll('[data-format]')];
 for(const b of btn)b.onclick=async()=>{
   const k=b.dataset.format;
   for(const t of btn)t.disabled=true;
   failure('');$('status').textContent=k==='pptx'?'正在生成，并重新核对导出的图表…':'正在本机生成文件…';
   try{
    const blob=k==='png'?await png(state):k==='pptx'?await native(state):new Blob([JSON.stringify(R.certificate(m,origin,focus),null,2)+'\n'],{type:'application/json;charset=utf-8'});
    if(!live(tag))return;
    const mark=(d.id||'复核')+'-'+d.a+'-'+d.b;
    const name='图与结论-'+mark.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,55)+'.'+k;
    download(blob,name);
    $('status').textContent=(k==='pptx'?'回读通过。':'')+'已请求浏览器保存 '+name+'。';
   }catch(e){if(live(tag)){failure(e.message||'生成失败，可选完整记录。');$('status').textContent='';}}
   finally{if(live(tag))for(const t of btn)t.disabled=false;}
 };
}
G.Outputs={menu,native,png,pngSVG,bundle};
})(globalThis);
