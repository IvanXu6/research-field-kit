'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const jobs=require('../lib/jobs.cjs'),P=require('../lib/png.cjs'),W=require('../app/work.js');
const M=require('../app/core.js'),S=require('../app/fixtures.js');
const tests=[];
function pass(name,condition){assert.ok(condition,name);tests.push(name);console.log('OK',name)}
const examples=path.join(__dirname,'..','examples');
const fixture=name=>path.join(examples,name);
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'paircheck-cli-'));
const bin=path.join(__dirname,'..','bin','paircheck.cjs');
function cli(args,code=0) {
  const proc=spawnSync(process.execPath,[bin,...args],{cwd:scratch,encoding:'utf8',windowsHide:true});
  if(proc.error)throw proc.error;
  assert.equal(proc.status,code,proc.stderr+proc.stdout);
  if(code)return proc.stderr;
  return JSON.parse(proc.stdout);
}
try{
  const base=jobs.pack(fixture('cloth.json'));
  const r=jobs.report(base);
  pass('explicit pair on generated pixels',JSON.stringify(r.rounds[0].decision.pairs)==='[[3,10]]');
  pass('one-based indices, no photo bytes in report',r.rounds[0].readings[1].positions[11].slot===12&&!JSON.stringify(r).includes('iVBOR'));
  const again=jobs.append(base,[fixture('cloth-c.png')]);
  pass('non-destructive append',again.rounds.length===2&&base.rounds.length===1);
  const out=jobs.report(again);
  pass('correctly laid out second round not pointed out',!out.rounds[1].decision.pairs.length&&out.rounds[1].reused);
  const trial=jobs.pack(fixture('tags.json')),h=jobs.report(trial).rounds[0];
  assert.deepEqual(h.decision.order.examplePairs,[[2,10],[6,10]]);
  pass('two sufficient explanations share slot 10',h.decision.order.sharedSlot===10);
  trial.rounds[0].lookup.known=[[10,2]];
  pass('one back label resolves the ambiguity',jobs.report(trial).rounds[0].decision.order.remaining===1);
  trial.rounds[0].lookup.known=[[10,10]];
  pass('contradictory evidence leaves no supported hypothesis',jobs.report(trial).rounds[0].decision.order.remaining===0);
  const board=[[120,40,90],[120,40,90],[82,135,58],[242,173,62],[197,198,186],[41,116,88],[49,207,205]];
  const y=board.slice();[y[1],y[3]]=[y[3],y[1]];
  pass('equal twin at an endpoint blocks single identification',
    !W.selected({flat:M.flat(board,y),rgb:[board,y],texture:{}},'flat').pairs.length);
  for(const perm of [[0,1,2,3],[2,0,1,3],[3,2,1,0]]){
    const x=[[40,80,66],[62,64,129],[168,101,101],[198,145,86]];
    const y=x.slice();[y[0],y[3]]=[y[3],y[0]];
    const v=M.flat(perm.map(i=>x[i]),perm.map(i=>y[i]));
    assert.deepEqual(v.list[v.gate.k].map(i=>perm[i]).sort(),[0,3]);
  }
  pass('candidate independent of labels on a unique match',true);
  for(const id of S.kinds){
    const layout=S.layout();
    const photos=['reference','target'].map((k,i)=>W.photoWithMarks(P.loadPixels(S.synth(id,i)),layout,k));
    const observations=W.analysis(photos);
    const expected={cloth:[[3,10]],still:[],twice:[[1,9],[4,11]],tags:[[2,10]],twin:[]};
    assert.deepEqual(W.toOne(W.selected(observations,'flat').pairs),expected[id]);
    if(id==='cloth')assert.deepEqual(W.toOne(W.selected(observations,'pattern').pairs),[[3,10]]);
  }
  pass('five scenes plus texture mode',true);
  const note="=1+2,quoted \"claim\"\nnext line";
  again.rounds[0].review={state:'yes',pairs:[[5,6]],flags:[3,10],memo:note};
  const replay=jobs.report(again);
  pass('preserve human statement when machine disagrees',replay.rounds[0].decision.reviewDisagreesWithReplay&&replay.rounds[0].review.memo===note);
  const csv=jobs.table(replay);
  pass('CSV quotes line breaks, escapes formulas',csv.includes("\"'=1+2,quoted \"\"claim\"\"\nnext line\""));
  const child=cli(['batch',fixture('cloth.json'),fixture('cloth-c.png'),'--synthetic','--work','two.paircheck.json','--out','two.csv']);
  pass('synthetic flag applies to appended files only when requested',child.rounds[1].synthetic&&!out.rounds[1].synthetic);
  pass('batch works outside repository',child.rounds.length===2&&!child.rounds[1].decision.pairs.length);
  const second=cli(['inspect','two.paircheck.json','--out','readings.json']);
  assert.deepEqual(child,second);
  pass('standalone work replays from another directory',true);
  const p=path.join(scratch,'two.csv'),before=fs.readFileSync(p);
  const err=cli(['inspect','two.paircheck.json','--out','two.csv'],2);
  pass('refuse overwrite',err.includes('已存在')&&fs.readFileSync(p).equals(before));
  pass('unequal numbers of samples rejected',cli(['inspect',fixture('invalid.json'),'--work','bad.paircheck.json'],2).includes('数量不同')&&!fs.existsSync(path.join(scratch,'bad.paircheck.json')));
  pass('summary is not a work file',cli(['inspect','readings.json'],2).includes('paircheck/input-1'));
  const bad=JSON.parse(fs.readFileSync(fixture('cloth.json'),'utf8'));
  bad.reference='../somewhere.png';fs.writeFileSync(path.join(scratch,'bad.json'),JSON.stringify(bad));
  pass('manifest restricted to its own directory',cli(['inspect','bad.json'],2).includes('清单文件夹'));
  const b=fs.readFileSync(fixture('cloth-a.png'));b[25]^=1;
  assert.throws(()=>P.decode(b),/校验失败/);
  assert.throws(()=>W.grid([[0,0],[1,0],[0,1],[1,1]],3,4),/四角/);
  assert.throws(()=>W.review({state:'other',pairs:[[2,2]]},4),/重复/);
  assert.throws(()=>W.review({state:'yes',pairs:[[2,7]]},4),/编号/);
  pass('corrupt PNG, crossing grid, duplicate pair and out-of-range review rejected',true);
  console.log('PASS',tests.length,process.version);
}finally{
  if(path.dirname(scratch)===path.resolve(os.tmpdir())&&path.basename(scratch).startsWith('paircheck-cli-'))
    fs.rmSync(scratch,{recursive:true,maxRetries:2});
}
