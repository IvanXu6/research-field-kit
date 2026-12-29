#!/usr/bin/env node
'use strict';
// Deliberately finite API. The caller supplies records, never a path or executable.
const fs=require('node:fs');
const bad=msg=>{throw Error(msg);};
function text(v){
 if(typeof v!=='string'||!v.trim()||v.includes('\0'))bad('Expected nonempty text.');
 return v;
}
function only(v,keys){
 if(!v||Array.isArray(v)||typeof v!=='object'||Object.keys(v).some(k=>!keys.includes(k)))bad('Unrecognized fields.');
}
function compute({op,values:v}){
 switch(op){
  case 'plan':only(v,['task','observed']);
    return require('./projects/probe-choice/probe.js').analyse(v.task,v.observed);
  case 'orders':only(v,['approved','revised']);
    return require('./projects/room-delta/delta.js').diff(text(v.approved),text(v.revised));
  case 'chart':only(v,['table','claim','better']);
    if(!['higher','lower'].includes(v.better??'higher'))bad('better must be higher or lower');
    if(text(v.claim).length>2400)bad('Please give a short claim');
    return require('./projects/chart-claim/src/check.cjs').checkText(text(v.table),{claim:v.claim,better:v.better??'higher'});
  case 'witness':only(v,['csv']);return require('./projects/decision-witness/witness.js').separate(text(v.csv));
  case 'audit':only(v,['csv']);return require('./projects/decision-witness/witness.js').comparePredictions(text(v.csv));
  default:bad('No such operation.');
 }
}
try{
 const wire=fs.readFileSync(0);
 if(wire.length>160000)bad('Input exceeds 160000 bytes.');
 const out=JSON.stringify(compute(JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(wire))));
 if(Buffer.byteLength(out)>110000)bad('Result is too large for the bridge. Use the individual CLI.');
 process.stdout.write(out+'\n');
}catch(e){
 const brief=String(e.message||'Invalid input.').split('\n')[0].slice(0,180);
 const message=/[A-Za-z]:[\\/]|MODULE_NOT_FOUND|Cannot find module|stdin|node:/.test(brief)?'Check bundled projects with python fieldkit.py verify.':brief;
 process.stdout.write(JSON.stringify({error:'invalid_or_unsupported',message})+'\n');
}
