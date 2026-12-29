'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {read,compare}=require('../layers.js');
const {png,chunk,fixtures}=require('../tools/fixtures.cjs');
const {spawnSync}=require('node:child_process');
const {deflateSync}=require('node:zlib');
const fs=require('node:fs'), path=require('node:path');
const here=path.resolve(__dirname,'..');
const mask=(a)=>({w:a.length,h:1,px:Uint8Array.from(a)});
const cli=(...args)=>spawnSync(process.execPath,['bin/region-check.cjs','examples/old.png','examples/new.png',...args],{cwd:here,encoding:'utf8'});
const load=(buf)=>read(new Blob([buf]));
test('coverage can be perfect even when the new mask includes other positions',()=>{
  const {area,stats}=compare(mask([0,1,1,0]),mask([3,3,8,3]));
  assert.equal(area,2);assert.equal(stats[0].coverage,1);assert.equal(stats[0].iou,.5);
  assert.deepEqual(stats[1],{id:3,count:3,hit:1,lost:1,added:2,coverage:.5,iou:.25});
});
test('empty reference is not a perfect mark',()=>{
  const z=mask([0,0]),r=compare(z,z,7);
  assert.equal(r.area,0);assert.equal(r.stats[0].coverage,null);assert.equal(r.stats[1].iou,null);
  assert.equal(compare(z,mask([1,1])).stats[0].iou,0);
});
test('bad input refused, including multiple old classes and dimension mismatch',()=>{
  assert.throws(()=>compare(mask([1,2]),mask([8,8])),/二值/);
  assert.throws(()=>compare(mask([0,1]),mask([1])),/尺寸/);
  assert.throws(()=>compare(mask([1]),{w:2,h:1,px:new Uint8Array(1)}));
  assert.throws(()=>compare(mask([1]),mask([1]),256));
});
test('PNG CRC, gray, dimensions, interlace flag and complete data are enforced',async()=>{
  const base=png(3,2,()=>17), wrong=Buffer.from(base);wrong[21]^=1;
  const head=(w,h,mode)=>chunk('IHDR',Buffer.from([0,0,0,w,0,0,0,h,8,0,0,0,mode]));
  for(const b of [Buffer.alloc(3),wrong,base.subarray(0,-1),png(1,1,()=>[1,1,1],3),
    ...[head(3,2,1),head(0,2,0),head(3,3,0),head(3,1,0)].map(h=>Buffer.concat([base.subarray(0,8),h,base.subarray(33)]))])
    await assert.rejects(load(b));
});
test('PNG filters 0/1/2/3/4 preserve integer labels',async()=>{
  const h=png(3,5,()=>0).subarray(0,33),raw=[0,11,9,6, 1,3,5,253, 2,2,254,4, 3,7,252,251, 4,250,1,250];
  const b=Buffer.concat([h,chunk('IDAT',deflateSync(Buffer.from(raw))),chunk('IEND',Buffer.alloc(0))]);
  const got=await load(b);
  assert.deepEqual([...got.px],[11,9,6,3,8,5,5,6,9,9,3,1,3,4,251]);
});
test('bad filter, split image data and transparent or animated files fail',async()=>{
  const h=png(3,1,()=>0).subarray(0,33);
  const data=chunk('IDAT',deflateSync(Buffer.from([0,8,8,8]))),end=chunk('IEND',Buffer.alloc(0));
  for(const chunks of [[chunk('IDAT',deflateSync(Buffer.from([5,8,8,8])))],[data,chunk('tEXt',Buffer.from('x\0z')),chunk('IDAT',Buffer.alloc(0))],
   ...['acTL','tRNS','fcTL','eXIf'].map(t=>[chunk(t,Buffer.alloc(2)),data])])
    await assert.rejects(load(Buffer.concat([h,...chunks,end])));
});
test('generated fixtures match decoded areas and web data',async()=>{
  const {files,script}=fixtures();
  for(const n of ['board.png','reference.png','old.png','new.png'])assert.ok(fs.existsSync(path.join(here,'examples',n)));
  assert.deepEqual(JSON.parse(script.slice(15,-2)).layers.map(l=>l.listed),[6,9]);
  const a=await load(files['old.png']),b=await load(files['new.png']);
  const c=compare(a,b,6);
  assert.deepEqual(c.stats.map(s=>[s.id,s.count,s.hit]),[[0,34384,14400],[5,3600,3600],[6,14400,10800],[9,16384,0]]);
});
test('independent sets agree across 512 binary mosaics',()=>{
  for(let n=0;n<512;n++){
    const old=Array.from({length:9},(_,i)=>(n>>i)&1),now=Array.from({length:9},(_,i)=>(i+3*n+Math.floor(i/4))%4);
    const pts=old.flatMap((q,i)=>q?[i]:[]);
    for(const r of compare(mask(old),mask(now)).stats){
      const sel=now.flatMap((q,i)=>q&&(!r.id||r.id===q)?[i]:[]);
      const k=sel.filter(i=>pts.includes(i)).length;
      assert.deepEqual([r.count,r.hit,r.iou,r.coverage],[sel.length,k,k/new Set([...pts,...sel]).size,pts.length?k/pts.length:null]);
    }
  }
});
test('CLI returns review for a missing id, even at threshold zero',()=>{
  const x=cli('--id','99','--min-coverage','0');assert.equal(x.status,2);assert.deepEqual(JSON.parse(x.stdout).failures,['id-absent']);
});
test('expected id, simultaneous inclusive limits and extra area',()=>{
  const x=cli('--id','6','--min-coverage','0.75','--min-iou','0.6');
  assert.equal(x.status,0);assert.equal(JSON.parse(x.stdout).status,'pass');
  assert.equal(cli('--min-iou','0.5').status,2);
  assert.equal(JSON.parse(cli().stdout).status,'measured');
});
test('invalid arguments do not yield analytical results',()=>{
  for(const a of [['--id','0'],['--id','1.5'],['--id','1','--id','2'],['--min-iou','3'],['--min-coverage',''],['--max','1']]){
    const x=cli(...a);assert.equal(x.status,1);assert.equal(x.stdout,'');
  }
});
