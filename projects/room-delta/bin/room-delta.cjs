#!/usr/bin/env node
'use strict'
const fs=require('node:fs')
const {diff}=require('../delta.js')
const args=process.argv.slice(2)
const help='Usage: room-delta approved.csv revised.csv [--check]'
if(args.length===1 && args[0]==='--help'){console.log(help);process.exit(0)}
function read(p){
 const s=fs.statSync(p)
 if(!s.isFile()||s.size>4000000)throw Error('Supply a CSV file under 4 MB.')
 return new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(p))
}
try{
 if(!(args.length===2||args.length===3&&args[2]==='--check'))throw Error(help)
 const r=diff(read(args[0]),read(args[1]))
 process.stdout.write(JSON.stringify(r,null,2)+'\n')
 if(args[2]&&(r.totals.check||r.totals.review||r.unassigned.length))process.exitCode=1
}catch(e){console.error(e.message);process.exitCode=2}
