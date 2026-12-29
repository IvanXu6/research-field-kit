'use strict';
const fs=require('node:fs'),path=require('node:path');
const P=require('./png.cjs'),W=require('../app/work.js');
function read(name,limit){
  const st=fs.statSync(name);
  if(!st.isFile()||st.size>limit)throw Error('文件过大或类型不正确 · '+name);
  return fs.readFileSync(name);
}
function readJson(name){
  const raw=read(name,W.MAX_FILE).toString('utf8').replace(/^\ufeff/,'');
  try{return JSON.parse(raw)}
  catch{throw Error('无效的 JSON，请使用 UTF-8 并检查逗号、引号。')}
}
function imageFile(base,name) {
  if(!name||name.startsWith('/')||name.includes('\\')||name.includes(':')||name.split('/').some(x=>!x||x==='..'||x==='.'))
     throw Error('图片路径必须位于清单文件夹内，路径分隔符用正斜杠。');
  const filename=fs.realpathSync(path.resolve(base,name));
  const rel=path.relative(base,filename);
  if(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))throw Error('图片超过清单文件夹范围。');
  return filename;
}
function shot(file){
  try{return P.payload(P.decode(read(file,42*1024*1024)))}
  catch(e){throw Error(path.basename(file)+' · '+e.message)}
}
function metric(file){return file.png.length+512}
function pack(file) {
  const v=readJson(file);
  if(v?.format==='paircheck/work-1')return W.normalize(v);
  const dir=fs.realpathSync(path.dirname(file));
  const work=W.normalize(v,{input:true});
  let size=0;
  function add(name){
    const t=shot(imageFile(dir,name));
    size+=metric(t);
    if(size>W.MAX_FILE)throw Error('图片总量超过 128 MiB，请拆分任务。');
    return t;
  }
  const obj={...work,format:'paircheck/work-1',reference:add(work.reference),rounds:work.rounds.map(r=>({...r,target:add(r.target)}))};
  return W.normalize(obj);
}
function append(work,files,{synthetic=false}={}) {
  if(work.rounds.length+files.length>60)throw Error('最多保留 60 轮，请分开处理。');
  const last=work.rounds.at(-1),out={...work,rounds:work.rounds.slice()};
  let size=metric(work.reference)+work.rounds.reduce((s,r)=>s+metric(r.target),0);
  for(const file of files){
    const target=shot(file);
    size+=metric(target);
    if(size>W.MAX_FILE)throw Error('照片总量过大。请分开处理。');
    if(target.width!==last.target.width||target.height!==last.target.height)
      throw Error('批量追加需要与上一张待核照尺寸相同。请改用网页单独标点。');
    out.rounds.push({target,synthetic,mode:last.mode,layout:last.layout,label:'复拍 '+(out.rounds.length+1)+(last.synthetic?' · 合成参照':''),reused:true});
  }
  return W.normalize(out);
}
function loadImage(photo){
  return P.loadPixels(P.decode(Buffer.from(photo.png,'base64')));
}
function report(work) {
  const ref=loadImage(work.reference);
  const rounds=work.rounds.map((r,i)=>{
    try{
      const pair=[W.photoWithMarks(ref,r.layout,'reference'),W.photoWithMarks(loadImage(r.target),r.layout,'target')];
      return W.inspect(work,i,pair);
    }catch(e){throw Error('第 '+(i+1)+' 次 · '+e.message)}
  });
  return {format:'paircheck/report-1',engine:W.VERSION,name:work.name,rounds};
}
function summary(report){
  return {format:'paircheck/summary-1',engine:report.engine,name:report.name,
    rounds:report.rounds.map(({round,label,review,decision,reused,synthetic})=>({round,label,reused,synthetic,decision,review}))};
}
module.exports={pack,append,report,summary,table:W.table};
