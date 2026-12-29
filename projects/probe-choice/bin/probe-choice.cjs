#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const {analyse}=require('../probe.js');
const help='probe-choice TASK.json [--observed READINGS.json]\nComputes the lowest worst-case remaining cost in up to two observations. Outputs JSON. Exit 0 for a plan or common action, 2 for ambiguity or unmatched observations, 1 for invalid input.';
function read(f){
 const info=fs.statSync(f);
 if(!info.isFile()||info.size>524288)throw Error('Choose a JSON file up to 512 KiB.');
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(f)));
}
try{
 const args=process.argv.slice(2);
 if(args.length===1&&args[0]==='--help')console.log(help);
 else{
  if(args.length!==1&&(args.length!==3||args[1]!=='--observed'))throw Error(help);
  const result=analyse(read(args[0]),args.length===3?read(args[2]):{});
  console.log(JSON.stringify(result,null,2));
  if(result.status==='unresolved'||result.status==='outside')process.exitCode=2;
 }
}catch(e){console.error(e.message);process.exitCode=1;}
