#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const jobs=require('../lib/jobs.cjs'),W=require('../app/work.js');
const help=`PairCheck ${W.VERSION}　/　样品换位核对
  node bin/paircheck.cjs inspect INPUT.json [--out record.json|audit.csv] [--work round.paircheck.json]
  node bin/paircheck.cjs batch INPUT.json PIC2.png [PIC3.png ...] [--synthetic] [--out audit.csv] [--work next.paircheck.json]
  node bin/paircheck.cjs --version
INPUT 可以是含相对 PNG 路径的清单，也可以是网页保存的完整工作单。
inspect 重算已有轮次。batch 追加照片，沿用最后一张的点位，只适合同一固定机位。
batch 使用 --synthetic 可把本次追加的示例图标为合成。
终端输出为简明 JSON。--out 写出全量读数 JSON 或每轮一行的 CSV。--work 保存可恢复的照片工作单。
已有文件不覆盖。只读本地图片，请核对取样框后再动实物。`;
function start(args) {
  if(args.length===1&&args[0]==='--version'){console.log(W.VERSION);return}
  if(!args.length||args.includes('--help')){console.log(help);return}
  const action=args.shift(),pos=[],options={};
  if(!['inspect','batch'].includes(action))throw Error('命令需为 inspect 或 batch，查看 --help。');
  while(args.length){
    const a=args.shift();
    if(a==='--synthetic'){
      if(action!=='batch'||options[a])throw Error('--synthetic 只适用于 batch，请勿重复。');
      options[a]=true;
    }else if(a==='--out'||a==='--work'){
      const v=args.shift();
      if(!v||v.startsWith('--')||options[a])throw Error('参数缺失或重复 '+a);
      options[a]=v;
    }else if(a.startsWith('--'))throw Error('未知参数 '+a);
    else pos.push(a);
  }
  if(action==='batch'?pos.length<2:pos.length!==1)throw Error('请核对输入文件数量，查看 --help。');
  const filenames=[options['--out'],options['--work']].filter(Boolean).map(x=>path.resolve(x));
  if(new Set(filenames).size!==filenames.length)throw Error('工作单与摘要请用不同文件名。');
  if(options['--work']&&!/\.paircheck\.json$/i.test(options['--work']))throw Error('工作单扩展名请用 .paircheck.json。');
  if(options['--out']&&(!/\.(csv|json)$/i.test(options['--out'])||/\.paircheck\.json$/i.test(options['--out'])))throw Error('摘要扩展名请用 .csv 或普通 .json。');
  for(const x of filenames){
    if(fs.existsSync(x))throw Error('文件已存在，请更换输出名 · '+x);
    if(!fs.statSync(path.dirname(x)).isDirectory())throw Error('请先创建输出目录。');
  }
  let work=jobs.pack(pos.shift());
  if(action==='batch')work=jobs.append(work,pos,{synthetic:options['--synthetic']===true});
  const result=jobs.report(work);
  const content=options['--work']?JSON.stringify(work):'';
  if(Buffer.byteLength(content)>W.MAX_FILE)throw Error('工作单超过 128 MiB。请拆分后保存。');
  if(options['--work'])fs.writeFileSync(options['--work'],content,{flag:'wx',mode:0o600});
  if(options['--out'])fs.writeFileSync(options['--out'],/\.csv$/i.test(options['--out'])?
    jobs.table(result):JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify(jobs.summary(result),null,2)+'\n');
}
try{start(process.argv.slice(2))}catch(e){
  console.error('paircheck · '+e.message);
  process.exitCode=2;
}
