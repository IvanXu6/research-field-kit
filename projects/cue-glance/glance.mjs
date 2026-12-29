#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {captions} from './web/ui.mjs';
import {readTracks} from './web/source.mjs';
import {at, single, hidden, overlay, checkPlan, dumpProject, parseProject,
        linePiece, markers, time} from './web/edit.mjs';

const help = [
  'node glance.mjs find --video original.mp4 --subs lines.srt [--base initial.cuts.json] [--hidden] --out audit',
  'node glance.mjs pick --video original.mp4 --draft audit/review.yuguang.json --take m2=8680:10210:R --out final',
  '--hidden  仅列出有明确左右标记、且说话者在字幕中点没被拍到的短句',
  '--take    编号=开始毫秒:结束毫秒:L或R，可重复。--drop 编号 可撤下特写',
  '普通横屏 H.264 MP4，可含 AAC。仅按时间和字幕列候选；画面模型在可选网页中。'
].join('\n');

function read(file,limit){
  const stat=fs.statSync(file);
  if(!stat.isFile()||!stat.size||stat.size>limit)throw Error('文件为空、超过上限或不是普通文件。');
  return fs.readFileSync(file);
}
const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
const json=file=>JSON.parse(decode(read(file,1200000)));
const stringify=obj=>JSON.stringify(obj,null,2)+'\n';

function inspect(file){
  const bytes=read(file,268435456);
  let video;
  try{video=readTracks(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)).video;}
  catch{throw Error('请使用普通 H.264 MP4，可含一条 AAC 音轨。其他格式请试网页。');}
  const duration=Math.round(video.seconds*1000);
  if(duration<1500||duration>600000||video.w/video.h<1.24||video.w/video.h>2.65)
    throw Error('请选择 1.5 秒到 10 分钟的双人横屏视频。');
  return {duration,key:createHash('sha256').update(bytes).digest('hex')};
}

export function find(text,base,hiddenOnly=false){
  const lines=captions(text,base.duration_ms);
  if((text.match(/-->/g)||[]).length!==lines.length)
    throw Error('部分时间码无效、超出片长或超过 2000 条。请先核对字幕。');
  const items=[],review=[];
  const skipped={overOneSecond:0,unmarked:0,inView:0};
  for(const [i,cue] of lines.entries()){
    if(cue.b-cue.a>1000){skipped.overOneSecond++;continue;}
    const tagged=/^\s*[\[【(（](左|右|L|R)(?:边|側|侧)?[\]】)）]/i.test(cue.body);
    const p=linePiece(cue,items,base);
    if(hiddenOnly&&!tagged){skipped.unmarked++;continue;}
    if(hiddenOnly&&!hidden(base,p)){skipped.inView++;continue;}
    if(items.length>=550)throw Error('短句超过 550 条，请按时间分段。');
    items.push(p);
    review.push({
      id:p.id,line:i+1,cue_ms:[cue.a,cue.b],midpoint_ms:p.t,
      initial:at(base,p.t),speaker:tagged?p.side:null,side_source:tagged?'subtitle':'guess',
      offscreen:tagged?hidden(base,p):null,suggestion:[p.from,p.to,p.side]
    });
  }
  return {items,review,skipped,parsed:lines.length};
}

export function choose(project,takes,drops){
  if(!takes.length&&!drops.length)throw Error('请指定 --take 或 --drop。不会自动接受全部候选。');
  const items=project.items.map(x=>({...x}));
  const used=new Set();
  function use(id){
    const p=items.find(x=>x.id===id);
    if(!p||used.has(id))throw Error('请检查候选编号，不能重复选择。');
    used.add(id);return p;
  }
  for(const arg of takes){
    const m=/^([mp]\d{1,4})=(\d{1,6}):(\d{1,6}):([LR])$/.exec(arg);
    if(!m)throw Error('请用 m2=8680:10210:R 指定编号、起止毫秒和左右。');
    const p=use(m[1]);
    if(!(p.t>=+m[2]&&p.t<+m[3]))throw Error('调整范围需要包含候选的中点。另一个时刻请在网页手动添加。');
    Object.assign(p,{from:+m[2],to:+m[3],side:m[4],status:'keep'});
  }
  for(const id of drops)use(id).status='skip';
  const selected=items.filter(p=>p.status==='keep');
  const cut=overlay(project.base,selected);
  return {items,selected,cut};
}

export function run(cmd,v){
  if(!v.video||!v.out)throw Error('需要 --video 和 --out。');
  if(fs.existsSync(v.out))throw Error('输出位置已存在，请换一个新目录。');
  const {duration,key}=inspect(v.video);
  let files={},result;
  if(cmd==='find'){
    if(!v.subs||v.draft||v.take||v.drop)throw Error('find 需要 --subs，可以另选 --base、--hidden。');
    if(v.hidden&&!v.base)throw Error('--hidden 需要 --base，先提供原剪法。');
    const base=v.base?checkPlan(json(v.base),duration):single(duration);
    const data=decode(read(v.subs,1200000));
    const {items,review,skipped,parsed}=find(data,base,!!v.hidden);
    const overview={format:'cue-glance/1',duration_ms:duration,parsed,skipped,review};
    files['review.yuguang.json']=stringify(dumpProject(key,base,items));
    files['review.json']=stringify(overview);
    const list=review.map(r=>[r.id,time(r.midpoint_ms,3),r.side_source==='guess'?'左右待定':r.offscreen?'当时在画外':'当时已在画面',
                                r.suggestion.join(':')].join('   '));
    files['listen.txt']=['在原片核对候选，只有明确选择才剪进去。','编号   字幕中点   机位提示   开始毫秒:结束毫秒:建议侧',
                         ...(list.length?list:['没有符合条件的短句。'])].join('\n')+'\n';
    result={parsed,candidates:items.length,unmarked_suggestions:review.filter(x=>!x.speaker).length,skipped};
  }else if(cmd==='pick'){
    if(!v.draft||v.subs||v.base||v.hidden)throw Error('pick 需要 --draft 和明确的 --take 或 --drop。');
    const project=parseProject(json(v.draft),key,duration);
    const {items,selected,cut}=choose(project,v.take||[],v.drop||[]);
    files['edit.cuts.json']=stringify(cut);
    files['edit.yuguang.json']=stringify(dumpProject(key,project.base,items));
    if(selected.length)files['marks.srt']='\uFEFF'+markers(selected);
    result={selected:selected.map(p=>p.id),clips:cut.clips.length};
  }else throw Error('请使用 find 或 pick。');
  fs.mkdirSync(path.dirname(path.resolve(v.out)),{recursive:true});
  fs.mkdirSync(v.out);
  for(const [name,value] of Object.entries(files))fs.writeFileSync(path.join(v.out,name),value,{flag:'wx'});
  return {duration_ms:duration,...result,files:Object.keys(files)};
}

function main(){
  const [cmd,...args]=process.argv.slice(2);
  if(!cmd||cmd==='--help')return console.log(help);
  if(cmd==='--version')return console.log('0.1.0');
  if(!['find','pick'].includes(cmd))throw Error('请使用 find 或 pick。');
  const options={hidden:{type:'boolean'}};
  for(const key of ['video','out','base','subs','draft','take','drop'])options[key]={type:'string',multiple:['take','drop'].includes(key)};
  const {values}=parseArgs({args,options,strict:true,allowPositionals:false});
  console.log(JSON.stringify(run(cmd,values)));
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  try{main();}catch(e){console.error(JSON.stringify({error:e.message}));process.exitCode=2;}
}

