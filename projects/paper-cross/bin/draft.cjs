#!/usr/bin/env node
'use strict';
const kit=require('../src/kit.js'),fs=require('node:fs');
try{
  const [task,file,flag,out,...extra]=process.argv.slice(2);
  const help='node bin/draft.cjs check input.json\nnode bin/draft.cjs draw input.json --out paper.svg';
  if(['-h','--help'].includes(task)){console.log(help);process.exit(0);}
  if(!['draw','check'].includes(task)||!file||extra.length||
     (task==='check'?(flag!==undefined||out!==undefined):flag!=='--out'||!out?.toLowerCase().endsWith('.svg')))throw Error(help);
  if(fs.statSync(file).size>256*1024)throw Error('JSON 文件上限为 256 KiB。');
  const design=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(fs.readFileSync(file)));
  const summary=kit.summary(design);
  if(out)fs.writeFileSync(out,kit.svg(design),{flag:'wx',encoding:'utf8'});
  console.log(JSON.stringify({...summary,out},null,2));
}catch(e){console.error(JSON.stringify({error:e.message}));process.exitCode=2;}
