#!/usr/bin/env node
'use strict'
const fs=require('node:fs'), {separate,comparePredictions,asTest}=require('../witness.js')
const args=process.argv.slice(2)
const help='witness pick table.csv | witness audit paired.csv | witness test table.csv --expect APPROVED_COLUMN'
if(args.length===1&&args[0]==='--help'){console.log(help);process.exit(0)}
try{
 const [cmd,file,flag,expected]=args
 if(!['audit','pick','test'].includes(cmd)||(cmd==='test'?args.length!==4||flag!=='--expect':args.length!==2))throw Error(help)
 const stat=fs.statSync(file)
 if(!stat.isFile()||stat.size>4e6)throw Error('请选择不超过 4 MB 的文件。')
 const text=new TextDecoder('utf8',{fatal:true}).decode(fs.readFileSync(file))
 if(cmd==='test')process.stdout.write(asTest(separate(text),expected))
 else process.stdout.write(JSON.stringify(cmd==='pick'?separate(text):comparePredictions(text),null,2)+'\n')
}catch(e){console.error(e.message);process.exitCode=2}
