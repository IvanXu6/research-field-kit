#!/usr/bin/env node
'use strict';
const {parseArgs}=require('node:util');
const fs=require('node:fs');
const api=require('../src/check.cjs');
const help=`图与结论 | chart-claim
node bin/check.cjs 文件.csv --claim "新模型每一项都高于基线，平均值也更高。"
node bin/check.cjs 文件.pptx --list
node bin/check.cjs 文件.pptx --chart 1 --text 2 [--out 核对.json]
--a 列名 --b 列名          多于两列时必填，区分大小写
--better higher|lower      “更好”是越高还是越低
--mixed / --same           不同指标跳过均值，或确认各行同量纲
--places 2                 只调显示精度，允许 0 至 6
--out 新文件.json          完整副本，拒绝覆写。默认完整 JSON 到标准输出
--fail-on-change           发现需要修改的句子时返回 3
退出码 0 完成，1 输入或写入错误，2 尚需作者确认，3 按选项阻止通过`;
const string={type:'string'},bool={type:'boolean'};
async function main(){
 const {values:v,positionals}=parseArgs({allowPositionals:true,strict:true,options:{
   help:bool,version:bool,list:bool,'fail-on-change':bool,mixed:bool,same:bool,
   chart:string,text:string,claim:string,a:string,b:string,better:string,places:string,out:string}});
 if(v.help){console.log(help);return;}
 if(v.version){console.log(require('../package.json').version);return;}
 if(positionals.length!==1)throw Error('一次指定一份材料。用 --help 看示例。');
 for(const name of ['chart','text','places'])if(v[name]!=null){
   if(!/^\d+$/.test(v[name]))throw Error('--'+name+' 应为整数。');
   v[name]=Number(v[name]);
 }
 if(v.list&&Object.keys(v).some(k=>!['list','out'].includes(k)))throw Error('--list 查看材料时请去掉核对参数。');
 const doc=await api.loadFile(positionals[0]);
 const result=v.list?api.inventory(doc):api.check(doc,v);
 const json=JSON.stringify(result,null,2)+'\n';
 if(v.out!==undefined){
   if(!/\.json$/i.test(v.out))throw Error('输出应是一个新的 .json 文件。');
   fs.writeFileSync(v.out,json,{flag:'wx',mode:0o600});
   console.log(JSON.stringify({status:result.status||'list',answer:result.answer,rows:result.n,output:v.out}));
 }else process.stdout.write(json);
 if(result.status==='confirm')process.exitCode=2;
 if(result.status==='revise'&&v['fail-on-change'])process.exitCode=3;
}
main().catch(e=>{
 const error=e.code==='EEXIST'?'输出已存在，请使用新文件名。':e.message;
 console.error(JSON.stringify({status:'error',code:e.code||'INPUT',error,details:e.details}));process.exitCode=1;
});
