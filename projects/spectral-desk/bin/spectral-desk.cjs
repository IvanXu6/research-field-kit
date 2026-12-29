#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const E=require('../lib/index.cjs');
const usage=`spectral-desk ${E.version} | offline
  node bin/spectral-desk.cjs compare lamps.csv materials.csv [--goal worst|average]
  node bin/spectral-desk.cjs measure lamps.csv calibration.csv rgb.csv spots.csv [--reading reading.csv] [--gray gray.csv]
  node bin/spectral-desk.cjs gray gray.csv
  node bin/spectral-desk.cjs resume ticket.spectral.json [--reading reading.csv] [--gray gray.csv]
Options
  --band auto|380-780|400-700     compare, measure or resume
  --out report.json|report.csv    also write an analysis file (new only)
  --work ticket.spectral.json     save full input for browser/CLI (new only)
  --synthetic                     mark demonstration data
Gray works without setup. Compare and measure require the CIE table (node scripts/prepare.cjs --help).
Input tables use UTF-8. Stdout is a JSON report. Invalid input exits 2.`;
function read(file,limit){
  const info=fs.statSync(file);
  if(!info.isFile()||info.size>limit)throw Error('请提供不超过 '+limit/1e6+' MB 的普通文件。');
  return new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(file));
}
function main(args){
  if(!args.length||['help','--help','-h'].includes(args[0]))return console.log(usage);
  if(args[0]==='--version')return console.log(E.version);
  const command=args.shift(),options={},pos=[];
  for(let i=0;i<args.length;i++){
    const key=args[i];
    if(!key.startsWith('--')){pos.push(key);continue}
    if(!['--goal','--reading','--gray','--work','--out','--band','--synthetic'].includes(key)||key in options)throw Error('未知或重复选项 '+key);
    if(key==='--synthetic'){options[key]=true;continue}
    if(!args[i+1]||args[i+1].startsWith('--'))throw Error(key+' 缺少参数。');
    options[key]=args[++i];
  }
  const out=options['--out'],work=options['--work'];
  if(work&&!work.endsWith('.spectral.json'))throw Error('工作单文件名请以 .spectral.json 结尾。');
  if(out&&(!/\.(csv|json)$/i.test(out)||out.toLowerCase().endsWith('.spectral.json')))throw Error('结果文件请用 .csv 或 .json，工作单请用 --work。');
  for(const p of [out,work].filter(Boolean)){
    if(fs.existsSync(p))throw Error('文件已存在，请更换输出文件名。');
    if(!fs.statSync(path.dirname(p)).isDirectory())throw Error('请先创建输出文件夹。');
  }
  let job;
  if(command==='resume'&&pos.length===1){
    job=E.parse(JSON.parse(read(pos[0],40e6)));
  }else{
    const keys={measure:['lamps','calibration','rgb','spots'],compare:['lamps','materials'],gray:['gray']}[command];
    if(!Array.isArray(keys)||pos.length!==keys.length)throw Error('参数数量或命令不对。\n'+usage);
    job={format:E.format,task:command,tables:Object.fromEntries(keys.map((key,i)=>[key,read(pos[i],6e6)]))};
  }
  if(options['--synthetic'])job.synthetic=true;
  if(options['--goal']){
    if(job.task!=='compare')throw Error('--goal 只适用于比较灯谱。');
    job.goal=options['--goal'];
  }
  if(options['--band']){
    if(job.task==='gray')throw Error('检查灰阶无需波段。');
    job.band=options['--band'];
  }
  for(const k of ['gray','reading']){
    const file=options['--'+k];
    if(file){
      if(job.task!=='measure')throw Error('--'+k+' 只适用于只量一处。');
      job.tables[k]=read(file,6e6);
    }
  }
  job=E.parse(job);
  const report=E.run(job),json=JSON.stringify(report)+'\n';
  const save=(p,s)=>fs.writeFileSync(p,s,{encoding:'utf8',flag:'wx',mode:0o600});
  if(out)save(out,/\.csv$/i.test(out)?E.toCSV(report):json);
  if(work)save(work,JSON.stringify(job,null,2)+'\n');
  process.stdout.write(json);
}
try{main(process.argv.slice(2))}catch(err){
  process.stderr.write(JSON.stringify({error:err.message})+'\n');
  process.exitCode=2;
}
