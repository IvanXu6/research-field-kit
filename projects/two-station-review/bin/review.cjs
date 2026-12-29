#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),review=require('../src/review.js');
const help=[
 'node bin/review.cjs sample --out pair.csv [--rate 2048] [--seconds 32|96] [--mode mix|pair|single|quiet] [--seed 617]',
 'node bin/review.cjs scan pair.csv --rate 2048 [--gps SECONDS] [--at SECONDS] [--lag SAMPLES] [--note TEXT] [--out report.json]',
 'node bin/review.cjs scan record.json [--at SECONDS] [--out report.json]',
 'node bin/review.cjs clip pair.csv --rate 2048 --at SECONDS --out excerpt.csv'
].join('\n');
function run(args){
 const operation=args.shift();
 if(['-h','--help'].includes(operation))return console.log(help);
 if(!['sample','scan','clip'].includes(operation))throw Error(help);
 const make=operation==='sample',slice=operation==='clip';
 const file=make?null:args.shift(),options=new Map();
 const flags=make?['--rate','--seconds','--mode','--seed','--out']:
    slice?['--rate','--gps','--at','--out']:['--rate','--gps','--at','--lag','--note','--out'];
 while(args.length){
   const name=args.shift(),value=args.shift();
   if(!flags.includes(name)||value===undefined||options.has(name))throw Error(help);
   options.set(name,value);
 }
 const get=(k,def=undefined)=>options.has('--'+k)?options.get('--'+k):def;
 const num=(k,def=undefined)=>{
   const s=get(k);
   if(s===undefined)return def;
   if(!s.trim()||!Number.isFinite(+s))throw Error('参数 --'+k+' 需要数值。');
   return +s;
 };
 const out=get('out');
 if(out!==undefined&&!out.endsWith(make||slice?'.csv':'.json'))throw Error('输出文件扩展名须与格式一致。');
 if((make||slice)&&!out||slice&&get('at')===undefined)throw Error(help);
 function write(value,summary){
   if(!out){console.log(value.trimEnd());return;}
   fs.writeFileSync(out,value,{encoding:'utf8',flag:'wx'});
   console.log(JSON.stringify({out,bytes:Buffer.byteLength(value),...summary},null,2));
 }
 if(make){
   const fs=num('rate',2048),seconds=num('seconds',32),mode=get('mode','mix'),seed=num('seed',617);
   return write(review.encode(review.simulate({fs,seconds,mode,seed})),{fs,seconds,mode,seed});
 }
 if(!file||fs.statSync(file).size>review.maxBytes)throw Error('请选择 32 MiB 内的输入文件。');
 const text=new TextDecoder('utf8',{fatal:true}).decode(fs.readFileSync(file));
 const pair=review.source(text,{rate:num('rate'),gps:num('gps')});
 const result=review.scan(pair),view=review.focus(result,num('at',result.summary.paired.sec),num('lag'));
 if(slice)return write(review.clip(result,view),{start:view.start,end:view.end,fs:pair.fs});
 const report=review.report(result,view,get('note',''));
 write(JSON.stringify(report,null,2)+'\n',{paired:result.summary.paired,contrast:result.summary.contrast,
   peakModelSec:result.summary.model?.peakSec??null,focus:view.sec});
}
try{run(process.argv.slice(2));}
catch(e){console.error(JSON.stringify({error:e.message}));process.exitCode=2;}
