#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const api=require('./src/core.cjs');
const Pack=require('./src/pack.js');
const usage = [
  'OneCheck 0.2.0 · 用稳定编号检查表格勾选和提交',
  'node onecheck.cjs suggest "给名单加全选"',
  'node onecheck.cjs create scenario.json --out cases',
  'node onecheck.cjs run cases adapter.mjs --out receipt [--view-only]',
  'node onecheck.cjs check cases actual.json [--out receipt] [--view-only]',
  'node onecheck.cjs topics',
  '0 通过（PARTIAL 只表示共同要求通过），1 不符，2 输入或适配器错误，3 缺提交证据。'
].join('\n');
function read(p) {
  const f=fs.lstatSync(p);
  if (!f.isFile() || f.size>512*1024) throw Error('JSON 需要是 512 KB 以内的普通文件。');
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(p)));
}
const json=data=>JSON.stringify(data,null,2)+'\n';
function parse(tokens) {
  const args=[];
  let out, viewOnly=false;
  while (tokens.length) {
    const v=tokens.shift();
    if (v==='--out' && out===undefined && tokens[0] && !tokens[0].startsWith('--')) out=tokens.shift();
    else if (v==='--view-only' && !viewOnly) viewOnly=true;
    else if (v.startsWith('--')) throw Error(usage);
    else args.push(v);
  }
  return {args,out,viewOnly};
}
function ensureNew(dir) {
  if (!dir) throw Error('用 --out 指定新目录。');
  if (fs.existsSync(dir)) throw Error('输出已存在，换一个新目录。未覆盖任何文件。');
}
function write(dir,files) {
  ensureNew(dir);
  fs.mkdirSync(path.dirname(path.resolve(dir)),{recursive:true});
  fs.mkdirSync(dir,{mode:0o700});
  for (const [name,content] of Object.entries(files)) {
    const p=path.join(dir,name);
    fs.mkdirSync(path.dirname(p),{recursive:true});
    fs.writeFileSync(p,content,{flag:'wx',encoding:'utf8',mode:0o600});
  }
}
async function main(tokens) {
  const cmd=tokens.shift();
  if (!cmd || ['-h','--help','help'].includes(cmd)) return console.log(usage);
  if (cmd==='--version') return console.log(require('./package.json').version);
  const {args,out,viewOnly}=parse(tokens);
  if (cmd==='topics' && !args.length && !out && !viewOnly) return console.log(json(api.topics));
  if (cmd==='suggest' && args.length===1 && !out && !viewOnly) return console.log(json(api.suggest(args[0])));
  if (cmd==='create' && args.length===1 && !viewOnly) {
    ensureNew(out);
    const plan=api.create(read(args[0]));
    write(out,Pack.files(plan));
    return console.log(json({status:'CREATED',topic:plan.req.topic,decision:plan.req.decision,
      choice:plan.req.choice,cases:plan.req.cases.length,first:plan.expected.rules[0]}));
  }
  if (!['check','run'].includes(cmd) || args.length!==2) throw Error(usage);
  if (cmd==='run' || out) ensureNew(out);
  const plan=api.validate(read(path.join(args[0],'request.json')),read(path.join(args[0],'expected.json')));
  let actual;
  if (cmd==='run') {
    // This branch executes code only from the explicit, trusted adapter file. 'check' reads JSON only.
    const fn=path.resolve(args[1]);
    if (!/\.(?:cjs|mjs|js)$/i.test(fn) || !fs.lstatSync(fn).isFile()) throw Error('需要你信任的本地 .mjs、.cjs 或 .js 适配器。');
    const exercise=(await import(pathToFileURL(fn).href)).default;
    actual=await api.collect(plan.req,exercise);
  } else actual=read(args[1]);
  const report=api.evaluate(plan,actual,{viewOnly});
  if (out) {
    const body=json(actual);
    if (Buffer.byteLength(body)>512*1024) throw Error('回传超过 512 KB。');
    write(out,{'actual.json':body,'report.json':json(report)});
  }
  process.stdout.write(json(report));
  process.exitCode=report.passed?0:report.status==='INCOMPLETE'?3:1;
}
main(process.argv.slice(2)).catch(e=>{
  console.error(json({status:'ERROR',message:String(e.message||e).slice(0,600)}));
  process.exitCode=2;
});
