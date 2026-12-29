import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,existsSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {find,choose,run} from './glance.mjs';
import {at,overlay,parseProject,single} from './web/edit.mjs';

const dir=fileURLToPath(new URL('.',import.meta.url));
const file=name=>join(dir,'examples',name);
const base=JSON.parse(readFileSync(file('left.cuts.json'),'utf8'));
const sample=readFileSync(file('moving.srt'),'utf8');
const video=file('moving.mp4');
const seed=JSON.parse(readFileSync(file('review.yuguang.json'),'utf8'));

function scratch(t){
  const root=mkdtempSync(join(tmpdir(),'glance-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  return name=>join(root,name);
}
test('two off-camera replies, individual choice only',()=>{
  const {items}=find(sample,base,true);
  assert.equal(items.length,2);assert.equal(items[1].t,9375);
  assert.deepEqual(items,seed.items);
  const {cut,selected}=choose({base,items},['m2=8680:10210:R'],[]);
  assert.equal(selected.length,1);assert.equal(items[1].status,'open');
  assert.deepEqual([8679,8680,10209,10210,12500].map(t=>at(cut,t)),[...'LRRLR']);
  for(let t=0;t<22000;t++)if(t<8680||t>=10210)assert.equal(at(cut,t),at(base,t));
});
test('restore the current camera when an insert crosses two original cuts',()=>{
  const plan=single(6000,'L');
  plan.clips=[{start_ms:0,end_ms:1000,shot:'L'},{start_ms:1000,end_ms:1600,shot:'R'},
              {start_ms:1600,end_ms:6000,shot:'W'}];
  const final=overlay(plan,[{from:550,to:1800,side:'R'}]);
  assert.deepEqual([549,550,1799,1800].map(t=>at(final,t)),[...'LRRW']);
});
test('unlabelled speech cannot be called offscreen',()=>{
  const text='WEBVTT\n\n00:00.760 --> 00:01.160\n嗯\n\n00:01.300 --> 00:02.301\n[右] ok';
  assert.equal(find(text,base,true).items.length,0);
  const row=find(text,base).review[0];
  assert.equal(row.speaker,null);assert.equal(row.offscreen,null);assert.equal(row.side_source,'guess');
  assert.equal(find(text,base).items.length,1);
  assert.throws(()=>find(text+'\n\n00:23.100 --> 00:24.200\n[左] hmm',base),/时间码/);
});
test('do not silently accept overlap, short cuts, duplicates, or a different source',()=>{
  const draft=parseProject(seed,seed.source_sha256,22000);
  for(const take of [[],['m1=2800:2900:L'],['m2=9300:9450:R'],
      ['m1=2000:3100:L','m1=2000:3300:R'],['m1=2500:9100:R','m2=9000:9900:L']])
    assert.throws(()=>choose(draft,take,[]));
  assert.throws(()=>parseProject(seed,'0'.repeat(64),22000),/另一条/);
});
test('rebuild the demo and feed a modified draft back to the editor',t=>{
  const tmp=scratch(t),out=tmp('不同目录');
  const data=run('find',{video,subs:file('moving.srt'),base:file('left.cuts.json'),hidden:true,out});
  assert.equal(data.candidates,2);
  assert.deepEqual(readFileSync(join(out,'review.yuguang.json')),readFileSync(file('review.yuguang.json')));
  const selected=tmp('挑选');
  run('pick',{video,draft:join(out,'review.yuguang.json'),take:['m2=8500:10210:R'],out:selected});
  const draft=JSON.parse(readFileSync(join(selected,'edit.yuguang.json'),'utf8'));
  assert.equal(parseProject(draft,seed.source_sha256,22000).items[1].from,8500);
  assert.match(readFileSync(join(selected,'marks.srt'),'utf8'),/00:00:08,500 --> 00:00:10,210/);
  run('pick',{video,draft:join(selected,'edit.yuguang.json'),drop:['m2'],out:tmp('撤回')});
  assert.ok(!existsSync(tmp('撤回/marks.srt')));
  assert.deepEqual(JSON.parse(readFileSync(tmp('撤回/edit.cuts.json'),'utf8')),base);
  assert.throws(()=>run('find',{out,video,subs:file('moving.srt')}),/已存在/);
});
test('CLI rejects unreadable MP4 before output',t=>{
  const tmp=scratch(t);
  writeFileSync(tmp('bad.mp4'),'sample');
  const r=spawnSync(process.execPath,[join(dir,'glance.mjs'),'find','--subs',file('moving.srt'),'--video',
                  tmp('bad.mp4'),'--out',tmp('bad')],{encoding:'utf8'});
  assert.equal(r.status,2);assert.match(JSON.parse(r.stderr).error,/MP4/);
  assert.ok(!existsSync(tmp('bad')));
});

