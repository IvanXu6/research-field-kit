#!/usr/bin/env node
'use strict';
// This CLI does not follow paths from Markdown or from an imported plan.
const fs = require('node:fs');
const path = require('node:path');
const vault = require('./src/vault.cjs');
function loadPlanner() {
  try { require.resolve('markdown-it'); }
  catch {
    throw Error('请在项目目录安装解析器。Run npm ci --ignore-scripts --no-audit --no-fund in note-mender.');
  }
  return require('./src/mend.cjs');
}
const help = [
  'node mend.cjs scan FOLDER [--pair-key FIELD] --out NEW_DIR',
  'node mend.cjs review OLD.md NEW.md [--vault FOLDER] --out NEW_DIR',
  'node mend.cjs apply OLD.md NEW.md PLAN.json [--place F1:1 --asset F1=PHOTO.png]',
  '  [--original F1=OLD.png] [--links-only] [--skip F2] --out NEW_DIR',
  'Repeat --place, --skip, --asset or --original once per figure. Omitted figures are held.'
];
function parse(args) {
  const op=args.shift();
  if (op==='--version')return {op:'version'};
  if (!op || op==='--help' || op==='-h')return {op:'help'};
  const count=new Map([['scan',1],['review',2],['apply',3]]).get(op);
  if (!count || args.length<count)throw Error(help.join('\n'));
  const files=args.splice(0,count);
  if (files.some(f=>f.startsWith('--')))throw Error('请先按顺序写入输入文件，再写选项。');
  const config={op,files,options:{place:[],skip:[],assets:{},originals:{},linksOnly:false}};
  const o=config.options;
  function value() {
    const v=args.shift();
    if (!v || v.startsWith('--'))throw Error('选项缺少参数。');
    return v;
  }
  while (args.length) {
    const key=args.shift();
    if (key==='--out' && !config.out)config.out=value();
    else if (key==='--vault' && op==='review' && !config.vault)config.vault=value();
    else if (key==='--pair-key' && op==='scan' && !config.pairKey)config.pairKey=value();
    else if (op==='apply') {
      if (key==='--place') {
        const m=/^(F[1-9]\d*):([123])$/.exec(value());
        if(!m)throw Error('放置参数示例为 --place F1:1。');
        o.place.push({id:m[1],option:Number(m[2])});
      } else if (key==='--skip') {
        const id=value();
        if(!/^F[1-9]\d*$/.test(id))throw Error('跳过参数示例为 --skip F2。');
        o.skip.push(id);
      } else if (key==='--links-only' && !o.linksOnly)o.linksOnly=true;
      else if (key==='--asset'||key==='--original') {
        const m=/^(F[1-9]\d*)=(.+)$/.exec(value());
        const groups=key==='--asset'?o.assets:o.originals;
        if (!m || Object.hasOwn(groups,m[1]))throw Error('每张图只给一个文件，例如 --asset F1=tide.png。');
        groups[m[1]]=m[2];
      } else throw Error('未知或重复的选项 '+key);
    } else throw Error('未知或重复的选项 '+key);
  }
  if (!config.out)throw Error('需要 --out 指向一个尚不存在的目录。');
  if (fs.existsSync(config.out))throw Error('输出目录已存在。请选择新的目录名。');
  return config;
}
function readImages(options) {
  let total=0;
  for(const group of [options.assets,options.originals]) {
    for(const [id,file] of Object.entries(group)) {
      const info=fs.lstatSync(file);
      total+=info.size;
      if(!info.isFile() || info.isSymbolicLink() || info.size>20*1024*1024 || total>160*1024*1024)
        throw Error('请选普通图片文件，每张最多 20 MiB，输入图片合计最多 160 MiB。');
      group[id]={name:path.basename(file),bytes:fs.readFileSync(file)};
    }
  }
}
function write(out,items) {
  // Start only after a successful validation. Never merge with an existing directory.
  fs.mkdirSync(out,{mode:0o700});
  for (const [name,content] of items) {
    const target=path.join(out,name);
    if(path.dirname(name)!=='.')fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700});
    fs.writeFileSync(target,content,{flag:'wx',mode:0o600});
  }
}
const json=value=>JSON.stringify(value,null,2)+'\n';
function run(c) {
  const [a,b,file]=c.files||[];
  if(c.op==='version')return {version:require('./package.json').version};
  if(c.op==='help')return {help};
  if(c.op==='scan') {
    const report=vault.scan(a,c.pairKey);
    write(c.out,[['groups.json',json(report)]]);
    return {files:report.files,groups:report.groups.length,ambiguous:report.ambiguousCount,
      ...(report.fieldPairs?{fieldPairs:report.fieldPairs.pairs.length,withheld:report.fieldPairs.withheld.length}:{}),
      skipped:report.skipped.length,result:'groups.json'};
  }
  const mend=loadPlanner();
  if(c.op==='review') {
    const {old,now,preview}=vault.compare(a,b,c.vault);
    const plan=mend.plan(old,now);
    write(c.out,[['plan.json',json(plan)],['review.json',json(preview)],['review.txt',mend.describe(plan,preview)]]);
    return {review:'review.txt',changedLinks:preview.changedLinks.length,oldOnlyLines:preview.oldOnlyLines,
      inbound:preview.inbound.length,scope:preview.scope,skipped:preview.skipped.length,
      figures:plan.figures.map(f=>({id:f.id,status:f.status}))};
  }
  const old=vault.readText(a),now=vault.readText(b);
  const saved=JSON.parse(vault.readText(file,8*1024*1024));
  readImages(c.options);
  const {raw,files,receipt}=mend.render(old,now,saved,c.options);
  write(c.out,[...files,['repaired.md',raw],['receipt.json',json(receipt)]]);
  return {file:'repaired.md',receipt:'receipt.json',inserted:receipt.inserted,
    skipped:receipt.records.filter(r=>r.action==='skip').length,
    held:receipt.records.filter(r=>r.action==='hold').length,assets:files.size};
}
if (require.main===module) {
  try {process.stdout.write(json({ok:true,...run(parse(process.argv.slice(2)))}));}
  catch(err) {process.stderr.write(json({ok:false,error:err.message}));process.exitCode=2;}
}
module.exports={run,parse};
