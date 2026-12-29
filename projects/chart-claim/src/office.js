/* Read Office native line / clustered bar charts and their nearby slide text. */
(function(G){
'use strict';
const node=typeof module==='object'&&module.exports;
const {first,children,one,all,text,val,id,pack,range,workbook,spreadsheet}=node?require('./book.js'):G.BookFile;
const T=node?require('./table.js'):G.Tables,A=node?require('./logic.js'):G.ChartCheck;
function content(node){
 if(!node)return null;
 const multi=first(node,'multiLvlStrCache'),layers=children(multi,'lvl');
 const block=first(node,'numCache')||first(node,'numLit')||first(node,'strCache')||first(node,'strLit')||layers[0];
 const ref=range(text(node,'f'));
 if(first(node,'multiLvlStrRef')&&layers.length!==1)throw Error('横轴包含多层分类，请把需要的一层粘贴成表。');
 if(!block){
   const single=text(one(node,'v'));
   return {ref,values:single?[single]:[],fmt:''};
 }
 const pts=children(block,'pt');
 let n=+val(multi||block,'ptCount')||0;
 for(const e of pts)n=Math.max(n,+e.getAttribute('idx')+1);
 if(!Number.isInteger(n)||n<0||n>10000)throw Error('单图最多支持 10,000 个条件。');
 const values=Array(n).fill('');
 for(const e of pts){const i=Number(e.getAttribute('idx'));if(!Number.isInteger(i)||i<0||i>=n)throw Error('图表点的序号不完整。');values[i]=text(e,'v').trim();}
 return {ref,values,fmt:text(block,'formatCode')};
}
function pctFormat(f){return /%/.test((f||'').replace(/"[^"]*"/g,'').replace(/\\%/g,''));}
function sameNum(x,y){
 if(!x||!y)return !x&&!y;
 try{if(A.canon(x)===A.canon(y))return true;}catch{return false;}
 return false;
}
async function parseChart(z,file,info){
 const doc=await z.read(file),area=first(doc,'plotArea');
 const plots=[...(area?.children||[])].filter(v=>/Chart$/.test(v.localName));
 if(plots.length!==1||!['lineChart','barChart'].includes(plots[0].localName))throw Error('只读取原生折线图和分组柱形图。');
 const plot=plots[0],series=children(plot,'ser'),flags=[],conflicts=[];
 if(series.length<2)throw Error('此图少于两条系列。');
 if(series.length>64)throw Error('图的系列过多，请只粘贴两条要对照的系列。');
 if(/stacked/i.test(val(plot,'grouping'))||first(doc,'filteredSeriesTitle')||first(doc,'filteredLineSeries')||first(doc,'filteredBarSeries'))throw Error('请先取消堆叠或系列筛选，或粘贴要比较的数值。');
 if(first(doc,'dispUnits'))flags.push('图上用了显示单位，这里读取源表数值。');
 const title=all(first(doc,'title'),'t').map(n=>text(n)).join('');
 const bookRef=first(doc,'externalData');
 let book=null,bookLabel='',compared=0,sourceCells=0,relpaths=0,labelsChecked=0;
 const percentAxis=pctFormat(first(first(area,'valAx'),'numFmt')?.getAttribute('formatCode'));
 if(bookRef){
  const src=(await z.rel(file)).get(id(bookRef));
  if(src&&/\.xlsx$/i.test(src)){
    bookLabel=src.split('/').pop();
    try{book=await workbook(await z.read(src,true));}catch{flags.push('未能展开内嵌工作簿。');}
  }
 }
 let formulas=0;
 const narrow=[];
 async function check(meta,index,role){
   if(!meta)return;
   const number=role==='数值';
   if(number)sourceCells+=meta.values.length;
   if(!book||!meta.ref)return;
   const {sheet,refs}=meta.ref,ws=await book.sheet(sheet);
   if(!ws)return;
   relpaths++;
   if(refs.length!==meta.values.length){
    conflicts.push({index,role,sheet,ref:refs[0],cached:meta.values.length+' 格',inBook:refs.length+' 格'});
    return;
   }
   for(let j=0;j<refs.length;j++){
    const loc=refs[j],r=ws.map.get(loc),x=meta.values[j],y=r?.raw??'';
    if(r?.formula)formulas++;
    if(number)compared++;else labelsChecked++;
    if((number?!sameNum(x,y):x.trim()!==y.trim())){
     const standardNumber=role==='条件'&&x!==''&&y!==''&&(sameNum(x,y)||x===r?.display);
     if(number&&x&&y&&Number.isFinite(+x)&&Number.isFinite(+y)&&+x!==0&&+y!==0&&Number(x).toPrecision(15)===Number(y).toPrecision(15)){
      narrow.push({index,j,role,sheet,ref:loc,cached:x,inBook:y});continue;
     }
     if(!standardNumber)conflicts.push({index,role,sheet,ref:loc,cached:x,inBook:y});
    }
   }
 }
 const out=[];let keys=null;
 for(let j=0;j<series.length;j++){
   const s=series[j],cat=content(one(s,'cat')),values=content(one(s,'val')),name=content(one(s,'tx'));
   if(!values||!values.values.length)throw Error('没有保存图表分数。请重新保存文稿或直接粘贴源表。');
   const n=values.values.length;
   const labels=cat?.values.length?cat.values:Array.from({length:n},(_,i)=>String(i+1));
   if(labels.length!==n||labels.some(v=>!v))throw Error('横轴有空值或点数不同，请核对原表。');
   if(keys&&(keys.length!==n||keys.some((v,i)=>v!==labels[i])))throw Error('系列使用了不同的横轴或顺序。请先在源表中按条件对齐。');
   if(!keys)keys=labels;
   await check(values,j,'数值');await check(name,j,'系列名');await check(cat,j,'条件');
   const pc=pctFormat(values.fmt)||percentAxis;
   const seriesName=name?.values[0]||'系列 '+(j+1);
   if(!name?.values?.[0]&&!flags.includes('系列缺少标题，临时按顺序编号。'))flags.push('系列缺少标题，临时按顺序编号。');
   const format=v=>pc&&v?A.percentFraction(v):v;
   const visible=values.values.map(format),recorded=visible.slice();
   for(const r of narrow)if(r.index===j)recorded[r.j]=format(r.inBook);
   out.push({name:T.label(seriesName),values:visible,recorded});
 }
 const agreement=compared===sourceCells&&compared>0&&!conflicts.length;
 if(narrow.length)flags.push(narrow.length+' 格在 15 位有效数字之外有差异，已另核对胜负与均值方向。');
 if(!agreement&&!conflicts.length)flags.push(compared?'工作簿只核实了部分点，其他点按图表缓存。':'只读到图表缓存，未核对源表。');
 if(formulas)flags.push('内嵌表有公式，按保存时的结果核对。');
 const styleLabel=plot.localName==='barChart'?'柱形图':'折线图';
 return {...info,name:info.page+' · '+(title||styleLabel+' '+info.order),title,kind:plot.localName==='barChart'?'bar':'line',
          series:out,keys,flags,conflicts,narrow,trace:{micro:narrow.length,book:bookLabel,compared,sourceCells,labelsChecked,agreement,location:file,relpaths}};
}
async function presentation(input){
 const z=await pack(input),file='ppt/presentation.xml',p=await z.read(file),rels=await z.rel(file);
 const slides=children(first(p,'sldIdLst'),'sldId').map(s=>rels.get(id(s)));
 if(slides.length>300)throw Error('一次最多读 300 页，请只另存需检查的页面。');
 const charts=[],issues=[];let pictures=0;
 for(let i=0;i<slides.length;i++){
  const key=slides[i];if(!key)continue;
  const page='第 '+(i+1)+' 页',doc=await z.read(key);
  if(doc.documentElement.getAttribute('show')==='0')continue;
  const refs=all(doc,'chart').filter(c=>id(c));pictures+=all(doc,'pic').length;
  if(!refs.length)continue;
  const where=await z.rel(key);
  const claims=all(doc,'sp').flatMap(s=>all(s,'p')).map(k=>all(k,'t').map(v=>text(v)).join('').trim())
    .filter(s=>s.length>1&&s.length<=700);
  for(let j=0;j<refs.length;j++){
   try{
    if(charts.length>=80)throw Error('一次最多核对 80 幅图。');
    const file=where.get(id(refs[j]));
    if(!file)throw Error('找不到本地图表数据。');
    charts.push(await parseChart(z,file,{page,slide:i+1,order:j+1,claims:[...new Set(claims)]}));
   }catch(e){issues.push(page+' · '+e.message);}
  }
 }
 if(!charts.length&&!issues.length)issues.push(pictures?'这份幻灯片里找不到原生图表。若图是截图，请从源表粘贴数据。':'未找到原生折线图或分组柱形图，试试粘贴制图数据。');
 return {charts,issues};
}
async function load(file){
 if(!file||file.size===0)throw Error('文件为空。');
 if(file.size>72*1024*1024)throw Error('请只另存要比较的幻灯片，或粘贴数据。');
 let r,ext=file.name.toLowerCase().split('.').pop();
 if(!['pptx','xlsx','csv','tsv','txt'].includes(ext))throw Error('请选择 PPTX、XLSX、CSV 或 TSV。图片请粘贴制图数据。');
 if(['csv','tsv','txt'].includes(ext)&&file.size>5*1024*1024)throw Error('请把文本数据控制在 5 MB 以内。');
 const data=await file.arrayBuffer();
 if(ext==='pptx')r=await presentation(data);
 else if(ext==='xlsx')r=await spreadsheet(data);
 else{
  let s;
  const v=new Uint8Array(data,0,Math.min(3,data.byteLength));
  if(v[0]===255&&v[1]===254)s=new TextDecoder('utf-16le').decode(data);
  else if(v[0]===254&&v[1]===255)s=new TextDecoder('utf-16be').decode(data);
  else{try{s=new TextDecoder('utf-8',{fatal:true}).decode(data);}catch{s=new TextDecoder('gb18030',{fatal:true}).decode(data);}}
  r={charts:[T.fromText(s,'文本表格')],issues:[]};
 }
 if(!r.charts.length)throw Error(r.issues[0]||'请检查表头或粘贴选区。');
 return {...r,filename:file.name,kind:ext};
}
const api={load,presentation,spreadsheet};
if(node)module.exports=api;else G.OfficeInput=api;
})(globalThis);
