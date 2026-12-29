/* Values only. No external relationships, stylesheets or evaluated formulas. */
(function(G){
'use strict';
const node=typeof module==='object'&&module.exports;
const A=node?require('./logic.js'):G.ChartCheck,T=node?require('./table.js'):G.Tables;
const setup=node?require('./office-runtime.js'):G.OfficeSetup;
const first=(p,n)=>p?.getElementsByTagNameNS('*',n)[0]||null;
const children=(p,n)=>[...(p?.children||[])].filter(x=>x.localName===n);
const one=(p,n)=>children(p,n)[0];
const all=(p,n)=>[...(p?.getElementsByTagNameNS('*',n)||[])];
const text=(p,n)=>String((n?first(p,n):p)?.textContent||'');
const val=(p,n)=>one(p,n)?.getAttribute('val')||'';
function id(p){return [...p.attributes].find(a=>a.localName==='id'&&a.prefix)?.value||p.getAttribute('r:id')}
function relpath(p){const i=p.lastIndexOf('/');return p.slice(0,i+1)+'_rels/'+p.slice(i+1)+'.rels';}
function resolve(p,target){
 if(!target||/^(?:[a-z]+:|\/\/)/i.test(target))return '';
 const parts=(target.startsWith('/')?[]:p.split('/').slice(0,-1));
 for(const x of target.replaceAll('\\','/').split('/')){
  if(!x||x==='.')continue;if(x==='..'){if(!parts.length)return '';parts.pop();}else parts.push(x);
 }
 return parts.join('/');
}
async function pack(input){
 if((input.size||input.byteLength)>72*1024*1024)throw Error('文件超过 72 MB。请另存相关幻灯片或直接粘贴图表数据。');
 const {JSZip,Parser}=await setup.input();
 let zip;
 try{zip=await JSZip.loadAsync(input)}catch{throw Error('打不开这个 Office 文件。请在 Office 里另存为未加密的 .pptx 或 .xlsx。');}
 if(Object.keys(zip.files).length>9000)throw Error('文件的内部条目太多，请拆分。');
 let sum=0;
 async function read(p,binary=false){
  const f=zip.file(p);
  if(!f)throw Error('缺少 '+p.slice(0,70)+'，请尝试粘贴原始数据。');
  const bytes=f._data?.uncompressedSize;
  if(!Number.isFinite(bytes)||bytes>(binary?32:16)*1024*1024||(sum+=bytes)>94*1024*1024)throw Error('文件内的表太大，请只复制需要的区域。');
  if(binary)return f.async('uint8array');
  const xml=await f.async('string');
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('不支持带外部实体的 XML。');
  const doc=new Parser(node?{onError(level){if(level!=='warning')throw Error('图表 XML 不完整。')}}:undefined).parseFromString(xml,'application/xml');
  if(first(doc,'parsererror'))throw Error('图表 XML 不完整。');
  return doc;
 }
 async function rel(p){
  const pairs=new Map(),k=relpath(p);if(!zip.file(k))return pairs;
  const d=await read(k);
  for(const e of all(d,'Relationship')){
   const target=e.getAttribute('Target');
   if(e.getAttribute('TargetMode')==='External')continue;
   const path=resolve(p,target);
   if(path&&zip.file(path))pairs.set(e.getAttribute('Id'),path);
  }
  return pairs;
 }
 return {zip,read,rel};
}
function col(index){let s='';for(let n=index;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
function cell(s){
 const m=/^\$?([a-z]{1,3})\$?([1-9]\d{0,6})$/i.exec(s);
 if(!m)return null;
 return {x:[...m[1].toUpperCase()].reduce((v,a)=>v*26+a.charCodeAt(0)-64,0),y:Number(m[2])};
}
function range(form){
 const m=String(form).trim().replace(/^=/,'').match(/^(?:'((?:[^']|'')+)'|([^!]+))!(\$?[A-Z]{1,3}\$?[1-9]\d*)(?::(\$?[A-Z]{1,3}\$?[1-9]\d*))?$/i);
 if(!m)return null;
 const a=cell(m[3]),b=cell(m[4]||m[3]);
 if(!a||!b||a.x>b.x||a.y>b.y||(a.x!==b.x&&a.y!==b.y)||b.x-a.x+b.y-a.y>=10000)return null;
 const refs=[];
 for(let y=a.y;y<=b.y;y++)for(let x=a.x;x<=b.x;x++)refs.push(col(x)+y);
 return {sheet:m[1]?.replaceAll("''","'")||m[2],refs};
}
const combined=n=>all(n,'t').map(t=>text(t)).join('');
async function workbook(bytes){
 const z=await pack(bytes),base='xl/workbook.xml';
 const doc=await z.read(base),relations=await z.rel(base);
 const sheets=all(doc,'sheet').map(e=>({name:e.getAttribute('name'),path:relations.get(id(e)),visible:!['hidden','veryHidden'].includes(e.getAttribute('state'))})).filter(q=>q.path);
 if(!sheets.length)throw Error('找不到可读的工作表。');
 if(sheets.length>60)throw Error('工作表太多，请先另存要核对的那张表。');
 const strings=z.zip.file('xl/sharedStrings.xml')?all(await z.read('xl/sharedStrings.xml'),'si').map(combined):[];
 const formats={9:'0%',10:'0.00%'},styles=[];
 if(z.zip.file('xl/styles.xml')){
  const st=await z.read('xl/styles.xml');
  for(const e of all(st,'numFmt'))formats[e.getAttribute('numFmtId')]=e.getAttribute('formatCode');
  for(const e of children(first(st,'cellXfs'),'xf'))styles.push(+e.getAttribute('numFmtId'));
 }
 const cache=new Map();
 async function sheet(name){
  if(cache.has(name))return cache.get(name);
  const s=sheets.find(v=>v.name===name);
  if(!s)return null;
  const doc=await z.read(s.path),cells=all(first(doc,'sheetData'),'c'),map=new Map();
  if(cells.length>120000)throw Error('列太多或表过长。建议直接粘贴选区。');
  let last=0,width=0,formulas=0,unresolved=0,dates=0,hidden=0;
  for(const c of cells){
   const ref=c.getAttribute('r'),p=cell(ref);
   if(!p)continue;
   const kind=c.getAttribute('t'),fmt=styles[+c.getAttribute('s')],formula=!!one(c,'f');
   let display=text(c,'v');
   if(kind==='s')display=strings[Number(display)]??'';
   if(kind==='inlineStr')display=combined(c);
   if(kind==='e')display='#ERROR';
   if(formula) {formulas++;if(!display)unresolved++;}
   if(display===''&&!formula)continue;
   const isNum=['n',null,''].includes(kind);
   const raw=display;
   if(isNum&&display&&/(?:%)/.test(String(formats[fmt]||'').replace(/"[^"]*"/g,'').replace(/\\%/g,'')))display=A.percentFraction(display);
   if(isNum&&display&&((fmt>=14&&fmt<=22)||/[ymdh]/i.test(String(formats[fmt]||'').replace(/"[^"]*"/g,''))))dates++;
   if(c.parentNode.getAttribute('hidden')==='1')hidden++;
   last=Math.max(last,p.y);width=Math.max(width,p.x);
   map.set(col(p.x)+p.y,{raw,display,formula});
  }
  const result={name,map,last,width,formulas,unresolved,dates,hidden};
  cache.set(name,result);
  return result;
 }
 return {sheet,sheets};
}
async function spreadsheet(bytes){
 const book=await workbook(bytes),charts=[],issues=[];
 for(const s of book.sheets.filter(s=>s.visible)){
  try{
   const r=await book.sheet(s.name);
   if(r.last>10001||r.width>256||r.width*r.last>150000)throw Error('超出单页行列范围');
   if(r.unresolved)throw Error('公式没有缓存值，请复制为数值后重试');
   const matrix=Array.from({length:r.last},(_,i)=>Array.from({length:r.width},(_,j)=>r.map.get(col(j+1)+(i+1))?.display||''));
   const chart=T.build(matrix,s.name);
   if(r.formulas)chart.flags.push('读取工作簿保存时的公式结果，没有重算。');
   if(r.dates)chart.flags.push('日期可能为 Excel 序号。导入前请核对横轴，或粘贴显示值。');
   if(r.hidden)chart.flags.push('工作表有隐藏行，按表中全部记录复查。');
   charts.push(chart);
  }catch(e){issues.push(s.name+' · '+e.message);}
 }
 return {charts,issues};
}
const api={first,children,one,all,text,val,id,pack,range,workbook,spreadsheet};
if(node)module.exports=api;else G.BookFile=api;
})(globalThis);
