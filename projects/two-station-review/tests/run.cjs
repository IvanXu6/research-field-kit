'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const R=require('..'),I=require('../src/input.js'),D=require('../src/dsp.js');
let n=0;
function ok(t,msg){assert.ok(t,msg);n++}
function eq(a,b){assert.deepEqual(a,b);n++}
function fail(fn){assert.throws(fn);n++}
const wave=Float64Array.from([1,2,4,8,16,32,64,128]),im=new Float64Array(8);
D.fft(wave,im);D.fft(wave,im,true);
ok(wave.every((x,i)=>Math.abs(x/8-2**i)<1e-11));
const ex=R.example(),input=R.encode(ex);
const pair=R.source(input,{rate:2048,gps:1126000000});
eq(pair.raw[0],ex.raw[0]);eq(pair.raw[1],ex.raw[1]);
const swapped=R.source(input.replace('H1,L1','L1,H1'),{rate:2048});
eq(swapped.raw[0],ex.raw[1]);eq(swapped.raw[1],ex.raw[0]);
fail(()=>R.source(input,{rate:1024}));
fail(()=>R.source(input,{rate:2048,gps:-1}));
fail(()=>R.source(input.replace('H1,L1','H1,X1'),{rate:2048}));
fail(()=>R.source(input.replace(/\n[^,]+,/,'\nNaN,'),{rate:2048}));
fail(()=>R.source('{"format":"pair-review-v1"}'));
fail(()=>R.source('H1,L1\n'+'1,1\n'.repeat(32768),{rate:1024}));
fail(()=>R.source('H1,L1\n'+'0,1\n'.repeat(32768),{rate:1024}));
for(const rate of [1024,2048,4096]){
  const x=rate===2048?pair:R.example({fs:rate}),s=R.scan(x),p=s.summary;
  eq(p.paired.lag,7);
  ok(p.paired.r<-.84);
  ok(Math.abs(p.paired.sec-16.375)<.05);
  eq(p.contrast.site,'L1');
  ok(Math.abs(p.contrast.sec-13.625)<.008);
  eq(p.model,null);
  const v=R.focus(s,p.paired.sec);
  eq(v.lag,7);eq(v.r,p.paired.r);
  ok(Math.abs(v.r)>Math.abs(v.zero));
  eq(v.best.curve.length,21);
  eq(v.end-v.start,.25);
  const clip=R.clip(s,v).trim().split('\n');
  eq(clip.length,rate/4+1);
  eq(clip[1].split(',').map(Number),[v.start,x.raw[0][v.start*rate],x.raw[1][v.start*rate]]);
  const rep=R.report(s,v,'check');
  eq(rep.selection.note,'check');
  eq(rep.selection.startGPS,rate===2048?1126000000+v.start:null);
  eq(R.focus(s,31.875,40).end,32);
  eq(R.focus(s,.125,-40).start,0);
  fail(()=>R.focus(s,32));fail(()=>R.focus(s,0));fail(()=>R.focus(s,10,-41));
}
const quiet=R.scan(R.example({mode:'quiet'}));
ok(quiet.summary.paired.score>0&&quiet.summary.paired.score<.5);
ok(quiet.summary.contrast.score>0&&quiet.summary.contrast.score<9);
const rev=R.scan(swapped);
eq(rev.summary.paired.lag,-7);eq(rev.summary.contrast.site,'H1');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'station-'));
function cli(code,...args){
  const proc=spawnSync(process.execPath,[path.resolve(__dirname,'../bin/review.cjs'),...args],{cwd:temp,encoding:'utf8'});
  eq(proc.status,code);
  return JSON.parse(proc.stdout||proc.stderr);
}
try{
  cli(0,'sample','--out','pair.csv');
  cli(2,'sample','--out','pair.csv');
  cli(2,'scan','pair.csv','--rate','1024');
  cli(2,'scan','pair.csv');
  const rep=cli(0,'scan','pair.csv','--rate','2048','--at','13.625','--note','保留');
  eq(rep.selection.sec,13.625);eq(rep.selection.note,'保留');
  cli(0,'clip','pair.csv','--rate','2048','--at','13.625','--out','short.csv');
  eq(fs.readFileSync(path.join(temp,'short.csv'),'utf8').trim().split('\n').length,513);
  console.log('PASS '+n+' assertions');
}finally{
 for(const f of fs.readdirSync(temp))fs.unlinkSync(path.join(temp,f));
 fs.rmdirSync(temp);
}
