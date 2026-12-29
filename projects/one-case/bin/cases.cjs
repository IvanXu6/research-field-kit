#!/usr/bin/env node
'use strict';
const fs=require('node:fs'), kit=require('../src/cases.js');
const help=[
 'node bin/cases.cjs ask job.json',
 'node bin/cases.cjs keep job.json --input KEY --expected VALUE --out confirmed.json',
 'node bin/cases.cjs export confirmed.json --out case.test.cjs',
 'node bin/cases.cjs verify confirmed.json outputs.json'
].join('\n');
function json(file){
  if(fs.statSync(file).size>8*1024*1024)throw Error('输入文件上限 8 MiB。');
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(file)));
}
function run(args){
  if(args.length===1&&['-h','--help'].includes(args[0])){console.log(help);return;}
  const [task,source,...rest]=args;
  if(!source||!['ask','keep','export','verify'].includes(task))throw Error(help);
  const input=json(source);
  let output;
  if(task==='ask'&&!rest.length)output=kit.ask(input);
  else if(task==='verify'&&rest.length===1) {
    output=kit.verify(input,json(rest[0]));
    if(output.status==='fail')process.exitCode=1;
  } else if(['keep','export'].includes(task)){
    const flags=task==='keep'?['--input','--expected','--out']:['--out'];
    const map=new Map();
    for(let i=0;i<rest.length;i+=2) {
      if(!flags.includes(rest[i])||map.has(rest[i])||rest[i+1]===undefined)throw Error(help);
      map.set(rest[i],rest[i+1]);
    }
    if(map.size!==flags.length)throw Error(help);
    const file=map.get('--out');
    const data=task==='keep'?kit.keep(input,map.get('--input'),map.get('--expected')):kit.read(input);
    const code=task==='export';
    if(!file.endsWith(code?'.cjs':'.json'))throw Error(code?'请输出到 .cjs 文件。':'请输出到 .json 文件。');
    const value=code?kit.testCode(data.examples):JSON.stringify(data,null,2)+'\n';
    const bytes=Buffer.byteLength(value);
    if(!code&&bytes>8388608)throw Error('输出超过 8 MiB，请缩小输入。');
    fs.writeFileSync(file,value,{encoding:'utf8',flag:'wx'});
    output={status:'saved',file,bytes,confirmed:data.examples.length};
  } else throw Error(help);
  console.log(JSON.stringify(output,null,2));
}
try { run(process.argv.slice(2)); }
catch(e){console.error(JSON.stringify({status:'error',message:e.message}));process.exitCode=2;}
