#!/usr/bin/env node
'use strict';
const {read,compare}=require('../layers.js');
const {open}=require('node:fs/promises');
const guide='region-check OLD.png NEW.png [--id 1..255] [--min-coverage 0..1] [--min-iou 0..1]\nExit: 0 measured/pass, 2 review, 1 invalid input. One binary and one integer grayscale mask. No resizing.';
async function parse(file){
  const f=await open(file,'r');
  try{
    const s=await f.stat();
    if(!s.isFile()||s.size>33554432)throw Error('Need a regular PNG file up to 32 MiB.');
    return await read(new Blob([await f.readFile()]));
  }finally{await f.close();}
}
async function main(argv){
  if(argv.length===1&&argv[0]==='--help'){console.log(guide);return;}
  const [left,right,...rest]=argv;
  if(!right||left.startsWith('--')||right.startsWith('--')||rest.length%2)throw Error(guide);
  const opts=new Map();
  for(let i=0;i<rest.length;i+=2){
    const [name,val]=rest.slice(i,i+2);
    if(opts.has(name)||!['--id','--min-coverage','--min-iou'].includes(name))throw Error(guide);
    if(name==='--id'?!/^[1-9]\d{0,2}$/.test(val)||+val>255:! /^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(val))throw Error(guide);
    opts.set(name,+val);
  }
  const a=await parse(left),b=await parse(right),id=opts.get('--id');
  const {area,stats}=compare(a,b,id);
  const row=stats.find(s=>s.id===(id??0));
  const failures=[];
  if(!area)failures.push('empty-reference');
  if(id&&!row.count)failures.push('id-absent');
  for(const key of ['iou','coverage']){
    const min=opts.get('--min-'+key);
    if(min!==undefined&&(row[key]===null||row[key]<min))failures.push('below-min-'+key);
  }
  const status=failures.length?'review':Array.from(opts.keys()).some(k=>k.startsWith('--min-'))?'pass':'measured';
  console.log(JSON.stringify({format:'region-check/v1',width:a.w,height:a.h,old_pixels:area,selected_id:id??'all',thresholds:Object.fromEntries(opts),status,failures,
    layers:stats.map(v=>({...v,id:v.id||'all'}))},null,2));
  if(failures.length)process.exitCode=2;
}
main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
