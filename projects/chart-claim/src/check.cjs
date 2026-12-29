'use strict';
/** Node-facing API. No filesystem writes, implicit column guesses or network calls. */
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const Office=require('./office.js'),Tables=require('./table.js'),Reason=require('./reason.js');
const model=require('./weights.json');
async function loadFile(file){
  const stat=await fs.stat(file);
  if(!stat.isFile())throw Error('请提供一个本地文件。');
  if(stat.size>72*1024*1024)throw Error('文件大于 72 MB，请截取需要的部分。');
  const bytes=await fs.readFile(file);
  const doc=await Office.load(new File([bytes],path.basename(file)));
  doc.digest=crypto.createHash('sha256').update(bytes).digest('hex');
  return doc;
}
function inventory(doc){
  return {file:doc.filename,sha256:doc.digest,issues:doc.issues,charts:doc.charts.map((c,i)=>({
    chart:i+1,title:c.name,series:c.series.map(s=>s.name),rows:c.keys.length,first:c.keys[0],last:c.keys.at(-1),
    slide_text:(c.claims||[]).map((value,j)=>({text:j+1,value})),warnings:c.flags||[],trace:c.trace,
    conflicts:(c.conflicts||[]).map(v=>({cell:v.sheet+'!'+v.ref,cache:v.cached,book:v.inBook,role:v.role}))
  }))};
}
function check(doc,opts={}){
  if(doc.charts.length!==1&&opts.chart==null)throw Error('有多幅图或多张表。用 --list 查看，再用 --chart 指定编号。');
  const i=opts.chart??1,c=doc.charts[i-1];
  if(!Number.isInteger(i)||!c)throw Error('无此图表编号。用 --list 查看。');
  if(c.series.length>2&&(opts.a==null||opts.b==null))throw Error('有多条系列，请用 --a 和 --b 分别指定完整列名。');
  if((opts.a==null)!==(opts.b==null))throw Error('请同时指定 --a 与 --b。');
  const resolve=(name,fallback)=>{
    if(name==null)return fallback;
    const indices=c.series.map((s,k)=>s.name===name?k:-1).filter(n=>n>=0);
    if(indices.length!==1)throw Error('找不到唯一的系列名称。用 --list 查看。');
    return indices[0];
  };
  const a=resolve(opts.a,0),b=resolve(opts.b,1);
  const conflicts=c.conflicts?.filter(t=>[a,b,-1].includes(t.index))||[];
  if(conflicts.length){
    const t=conflicts[0],error=Error('图表与源表不符。'+t.sheet+'!'+t.ref+' 图中 '+t.cached+'，内嵌表 '+t.inBook+'。请在源文件中确认。');
    error.code='SOURCE_CONFLICT';error.details=conflicts;throw error;
  }
  const pair=Tables.pair(c,a,b);
  if(opts.text!=null&&opts.claim!=null)throw Error('--claim 与 --text 只能用一个。');
  const claim=opts.text==null?opts.claim:c.claims?.[opts.text-1];
  if(opts.text!=null&&(!Number.isInteger(opts.text)||opts.text<1||!claim))throw Error('找不到这条同页文字，请用 --list 查看。');
  if(typeof claim!=='string'||!claim.trim()||claim.length>700)throw Error('请用 --claim 提供不超过 700 字的句子，或指定 --text 同页文字编号。');
  const better=opts.better??'unknown';
  if(!['higher','lower','unknown'].includes(better))throw Error('--better 可为 higher、lower 或 unknown。');
  if(opts.mixed&&opts.same)throw Error('--mixed 与 --same 只能用一个。');
  const mixed=opts.mixed?true:opts.same?false:Tables.mixedMetrics(c.keys);
  const places=opts.places??2;
  if(!Number.isInteger(places)||places<0||places>6)throw Error('显示小数位应为 0 至 6。');
  const runs=/划分|重复|轮次|次数|runs?|folds?/i.test(c.keyName||'');
  const data={...pair,claim:claim.trim(),source:c.name,kind:c.kind,filename:doc.filename,trace:c.trace,places,
    flags:[...(c.flags||[]),...doc.issues],unit:runs?'次':'项',scopeNoun:/划分|fold/i.test(c.keyName||'')?'划分':'',
    better:better==='higher'?1:better==='lower'?-1:0,mixed};
  const result=Reason.compute(data,model);
  const report=Reason.certificate(result);
  Object.assign(report.source,{sha256:doc.digest,chart:i,slide_text:opts.text??null});
  return report;
}
async function checkFile(file,opts){return check(await loadFile(file),opts)}
function checkText(tsv,opts){
  const hash=crypto.createHash('sha256').update(tsv).digest('hex');
  return check({filename:'inline',digest:hash,charts:[Tables.fromText(tsv,'文本表格')],issues:[]},opts);
}
module.exports={loadFile,inventory,check,checkFile,checkText};
