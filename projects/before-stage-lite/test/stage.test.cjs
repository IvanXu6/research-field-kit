'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const stage = require('../src/stage.js');
const cmp = require('../src/compare.js');
const ROOT = path.resolve(__dirname,'..');
const read = name => fs.readFileSync(path.join(ROOT,'examples',name));
const example = () => Promise.all(['first.srt','redo.vtt'].map(f=>stage.readTake(f,read(f))));

test('offline page and CLI use exactly the same original example', () => {
  require('../examples/sample.js');
  for (const name of ['first.srt','redo.vtt','goals.json']) {
    assert.equal(globalThis.StageSample[name], read(name).toString('utf8'));
  }
});

test('only the rehearsed point gets B evidence', async () => {
  const takes = await example();
  const report = stage.compare(stage.readGoals(read('goals.json')), takes, {only:2});
  assert.equal(report.focus,2);
  assert.deepEqual(report.items.map(r=>r.scope), ['first-only','paired','first-only']);
  assert.equal(report.items[1].a.status,'missing');
  assert.equal(report.items[1].b.status,'linked');
  assert.deepEqual(report.items[1].added,['420ms','30次']);
  assert.equal(report.items[0].b,null);
  assert.deepEqual(report.items[2].lost,[]);
  assert.equal(report.items[1].b.clip.lines[1].from,5.298);
  assert.equal(report.takes[0].inputSha256.length,64);
});

test('a full second take may omit an item, a single take never loses it', async () => {
  const takes = await example(), goals=stage.readGoals(read('goals.json'));
  const both = stage.compare(goals,takes,{focus:3});
  assert.equal(both.focus,3);
  assert.deepEqual(both.items[2].lost,['车号']);
  const first = stage.compare(goals,[takes[0]]);
  assert.ok(first.items.every(r=>r.b===null && r.lost.length===0 && r.scope==='single'));
  assert.ok(!('b.vtt' in stage.exportFiles(first,[takes[0]])));
  assert.throws(()=>stage.compare(goals,takes,{only:1,focus:2}),/--only/);
  assert.throws(()=>stage.compare(goals,takes,{only:0}),/编号/);
});

test('numbers, plans, direction and a known false positive about a competitor', () => {
  const check = text => cmp.analyzePoint({label:'从420ms降到180ms',keys:'420ms、180ms'},[{text,from:0,to:5}]);
  assert.deepEqual(check('从420毫秒降到1180毫秒').missing.map(t=>t.name),['180ms']);
  assert.equal(check('从180毫秒降到420毫秒').warning.type,'order');
  assert.equal(check('计划从420毫秒降到180毫秒').warning.type,'plan');
  assert.equal(check('还没有从420毫秒降到180毫秒').warning.type,'negative');
  assert.equal(check('对手从420毫秒降到180毫秒').status,'linked');
});

test('BOM, CRLF, VTT notes, tags, cue settings, aliases and VTT round trip', async () => {
  const input = '\uFEFFWEBVTT\r\n\r\nNOTE ok\r\n\r\nentry\r\n00:01.125 --> 00:03.999 align:start\r\n<i>时延</i>\r\n六秒。';
  const take = await stage.readTake('转录.VTT',Buffer.from(input));
  const result=stage.compare([{label:'等多久？',keys:'延迟/时延、6秒'}],[take]);
  assert.deepEqual(result.items[0].a.hit,['延迟/时延','6秒']);
  assert.deepEqual(stage.parseCaptions(stage.vtt(take.lines)),take.lines);
  assert.equal(take.lines[0].text,'时延 六秒。');
});

test('malformed, out of range or invalid UTF-8 inputs are rejected', async () => {
  for(const bad of ['WEBVTT','00:04.200 --> 00:04.100\n倒序','00:03.000 --> 10:00.001\n太长',
                    '00:01.000 --> 00:03.000\n一句\n00:03.000 --> 00:05.000\n两句']) {
    assert.throws(()=>stage.parseCaptions(bad),/字幕/);
  }
  await assert.rejects(stage.readTake('bad.srt',Buffer.from([0xff,0xfe,0x80])),/UTF-8/);
  await assert.rejects(stage.readTake('bad.txt',read('first.srt')),/SRT/);
  assert.throws(()=>stage.validateGoals([]),/要点/);
  assert.throws(()=>stage.validateGoals(Array(9).fill('测试')),/要点/);
});

function workspace(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'字幕复验 '));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const args = ['--goals','要点.json','--a','柜台 甲.srt','--out','结果'];
  const run = extra=>spawnSync(process.execPath,[path.join(ROOT,'stage.cjs'),...args,...extra],
    {cwd:tmp,encoding:'utf8'});
  const write=(name,s)=>fs.writeFileSync(path.join(tmp,name),s);
  write('要点.json',JSON.stringify([{label:'寄存柜从6秒降到2秒，测了多少次？',keys:'6秒、2秒、24次'}]));
  write('柜台 甲.srt','1\n00:00:00,200 --> 00:00:02,800\n寄存柜开门要等六秒。\n\n2\n00:00:03,000 --> 00:00:05,400\n高峰时段，我们记录了24次。\n');
  write('柜台 乙.vtt','WEBVTT\n\n00:01.100 --> 00:04.250\n寄存柜的平均开门时间从6秒降到2秒。\n');
  return {run,tmp,write};
}
test('a different story adds 2 seconds but loses the sample size, preserving exports', t => {
  const {run,tmp}=workspace(t);
  const args=['--b','柜台 乙.vtt','--words'];
  const result=run(args);
  assert.equal(result.status,0,result.stderr);
  const data=JSON.parse(result.stdout);
  assert.deepEqual(data.added,['2秒']);
  assert.deepEqual(data.lost,['24次']);
  const get=name=>fs.readFileSync(path.join(tmp,'结果',name),'utf8');
  const original=get('report.json');
  assert.ok(!original.includes('柜台')&&!original.includes(tmp));
  assert.equal(JSON.parse(original).items[0].b.clip.lines[0].from,1.1);
  assert.equal(stage.parseCaptions(get('a.vtt')).length,2);
  assert.equal(stage.parseCaptions(get('b.vtt')).length,1);
  assert.match(get('summary.txt'),/第二遍少找到 24次/);
  const repeated=run(args);
  assert.equal(repeated.status,2);
  assert.match(repeated.stderr,/已存在/);
  assert.equal(get('report.json'),original);
});
test('a failed CLI run does not leave a result folder', t => {
  const {run,tmp,write}=workspace(t);
  assert.equal(run(['--only','1']).status,2);
  write('错版.vtt','WEBVTT\n\n00:04.000 --> 00:01.000\n时间倒置');
  const bad=run(['--b','错版.vtt']);
  assert.equal(bad.status,2);
  assert.match(JSON.parse(bad.stderr).error,/字幕/);
  assert.equal(fs.existsSync(path.join(tmp,'结果')),false);
});

