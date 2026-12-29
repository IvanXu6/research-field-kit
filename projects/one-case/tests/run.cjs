'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const kit=require('..'),engine=require('../src/engine.js'),lab=require('../src/lab.js')(engine,[],{});
const spec=require('../samples/order.json'),pool=require('../samples/pool.json');
const root=path.resolve(__dirname,'..'),bin=path.join(root,'bin/cases.cjs');
const work=fs.mkdtempSync(path.join(os.tmpdir(),'one-case-'));
let count=0;
function equal(a,b){assert.deepEqual(a,b);count++}
function invalid(fn){assert.throws(fn);count++}
function processResult(code,...args){
  const r=spawnSync(process.execPath,args,{cwd:root,encoding:'utf8'});
  equal(r.status,code);
  return r;
}
function json(code,...args){
  const p=processResult(code,bin,...args);
  return JSON.parse(p.stdout||p.stderr);
}
try{
  const first=kit.ask(spec);
  equal(first.input,'CN-2-032');
  equal(first.options.map(o=>o.value),['032','2-032','2032']);
  const next=kit.keep(spec,first.input,'032');
  equal(kit.ask(next).status,'no_disagreement');
  equal(kit.ask(kit.keep(spec,first.input,'x')).status,'no_match');
  equal(kit.ask(spec),first);
  equal(kit.ask({examples:[['input','answer']]}).status,'done');
  const self=kit.ask(pool);
  equal(self.mode,'synthesis');
  equal(self.input,'TT-2-007');
  equal(self.options.some(o=>o.value==='007'),true);
  equal(kit.verify(next,[['CN-2-032','032'],['CA-104','104']]).errors,[]);
  equal(kit.verify(next,spec.examples).errors,[{input:'CN-2-032',expected:'032',actual:null}]);
  equal(kit.verify(next,require('../samples/observed.json')).errors[0].actual,'32');
  equal(kit.keep(pool,'W-019','').examples[1][1],'');
  equal(kit.keep(pool,'W-019',' 019 ').examples[1][1],' 019 ');
  invalid(()=>kit.read({examples:[[1,2]]}));
  invalid(()=>kit.read({examples:[['a','b'],['a','z']]}));
  invalid(()=>kit.read({...pool,pool:['AA-108']}));
  invalid(()=>kit.read({...spec,pool:['extra']}));
  invalid(()=>kit.read({...spec,drafts:[spec.drafts[0],spec.drafts[0]]}));
  invalid(()=>kit.keep(pool,'AA-108','099'));
  invalid(()=>kit.verify(next,[['CN-2-032','032'],['CN-2-032','032']]));
  const demo=lab.demos.order,q=lab.query(demo);
  equal(q.input,first.input);equal(lab.trial(demo,q,'032').blocked,true);
  equal(lab.trial(demo,q,'032',1).blocked,false);
  equal(lab.trial(demo,q,'032',1,true).blocked,true);
  const input='samples/order.json',out=path.join(work,'confirmed.json'),test=path.join(work,'case.test.cjs');
  equal(json(0,'ask',input),first);
  equal(json(0,'keep',input,'--input',first.input,'--expected','032','--out',out).confirmed,2);
  equal(json(2,'keep',input,'--input',first.input,'--expected','x','--out',out).status,'error');
  equal(JSON.parse(fs.readFileSync(out,'utf8')),next);
  equal(json(1,'verify',out,'samples/observed.json').status,'fail');
  equal(json(0,'export',out,'--out',test).confirmed,2);
  equal(processResult(0,test,'samples/transform.cjs').stdout.trim(),'PASS 2/2');
  const mismatch=processResult(1,test,'samples/broken.cjs');
  equal(mismatch.stdout.trim(),'FAIL 1/2');equal(JSON.parse(mismatch.stderr).actual,'32');
  const special='"; throw Error("no"); // \n</script>\u2028';
  const portable=path.join(work,'edge.test.cjs');
  fs.writeFileSync(portable,kit.testCode([[special,special],['测试','测试']]));
  const custom=path.join(work,'transform.cjs');
  fs.writeFileSync(custom,'module.exports=x=>x;');
  equal(processResult(0,portable).stdout.trim(),'PASS 2/2');
  console.log('PASS '+count+' assertions');
} finally {
  for(const p of fs.readdirSync(work))fs.unlinkSync(path.join(work,p));
  fs.rmdirSync(work);
}
