'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),sample=n=>path.join(root,'samples',n);
const api=require('../src/check.cjs'),docs=require('../scripts/examples.cjs');
let n=0;
function equal(a,b){assert.deepEqual(a,b);n++}
function command(params,status=0){
 const p=spawnSync(process.execPath,[path.join(root,'bin/check.cjs'),...params],{encoding:'utf8',maxBuffer:1e6});
 assert.equal(p.status,status,p.stderr||p.stdout.slice(0,180));n++;
 return JSON.parse((p.status===1?p.stderr:p.stdout).trim());
}
(async()=>{
 const b=require('../scripts/build.cjs');
 equal(b.build()===fs.readFileSync(path.join(root,'index.html'),'utf8'),true);
 const office=fs.existsSync(path.join(root,'node_modules','jszip','package.json'));
 if(process.argv.includes('--office')&&!office)throw Error('Run npm run setup first.');
 if(office){
   const files=await require('../scripts/samples.cjs').create();
   for(const [f,bytes] of Object.entries(files))equal(fs.readFileSync(sample(f)).equals(bytes),true);
 }else{
   await assert.rejects(require('../src/office-runtime.js').input(),{code:'OFFICE_SETUP'});n++;
 }
 const claim=docs[0].claim;
 for(const file of office?['light.csv','light.xlsx','review.pptx']:['light.csv']){
   const q=await api.checkFile(sample(file),file.endsWith('pptx')?{text:2}:{claim});
   equal(q.status,'revise');equal(q.n,8);equal(q.points[5].order,'<');equal(q.points[5].key,'逆光');
   equal(q.displayed_means,['95.13%','91.63%']);equal(q.clauses.map(c=>c.status),['fix','keep']);
   equal(q.clauses[0].unmet,[6]);equal(q.answer,'新模型的准确率在 8 项中有 7 项高于基线，平均准确率也更高。');
   equal((await api.checkFile(sample(file),{claim:q.answer})).status,'keep');
 }
 const comparison='条件,甲,乙\n红,1,2\n绿,3,1';
 equal(api.checkText(comparison,{claim:'甲在所有条件下都比乙高。'}).answer,'甲在 2 项中有 1 项高于乙。');
 equal(api.checkText(comparison,{claim:'乙的平均值比甲低。'}).status,'keep');
 for(const claim of ['甲比乙高。','甲在室内条件下都比乙高。','甲每一项都比乙高 5 个百分点。']){
  equal(api.checkText(comparison,{claim}).status,'confirm');
 }
 if(office){
 const inv=command([sample('review.pptx'),'--list']);
 equal(inv.charts[0].slide_text[1].value,claim);
 equal(inv.charts[0].trace.compared,16);
 equal(command([sample('review.pptx'),'--text','2','--fail-on-change'],3).status,'revise');
 const conflict=command([sample('conflict.pptx'),'--text','2'],1);equal(conflict.code,'SOURCE_CONFLICT');equal(conflict.details[0].ref,'B7');
 }
 equal(command([sample('latency.csv'),'--claim','新版每一项都优于旧版。'],2).answer,null);
 equal(command([sample('latency.csv'),'--claim','新版每一项都优于旧版。','--better','lower']).clauses[0].wins,3);
 equal(command([sample('latency.csv'),'--claim','新版每一项都不高于旧版。']).status,'keep');
 equal(command([sample('digits.csv'),'--claim',docs[2].claim,'--places','1']).points[2].display_tie_only,true);
 const m=api.checkText('情形\t新\t旧\t缓存\n红\t1\t2\t20\n绿\t2\t3\t9',{a:'新',b:'旧',claim:'新每一项都低于旧。'});
 equal(m.status,'keep');
 for(const claim of ['甲始终明显高于乙。','甲每一项都高于乙，丙也一样。','我们在所有条件都更好。','甲在所有室内条件都优于乙。','甲每次都比乙高 5 个百分点。']){
  equal(api.checkText('甲,乙\n2,1\n3,2',{claim,better:'higher'}).status,'confirm');
 }
 equal(api.checkText('甲,乙\n2,1\n,1',{claim:'甲每次都高于乙。'}).status,'confirm');
 equal(api.checkText('甲,乙\n2,1\n3,1',{claim:'甲平均高于乙。',mixed:true}).answer,null);
 equal(api.checkText('A,B\n0.30000000000000001,0.3',{claim:'A 每一项都高于 B。'}).status,'keep');
 equal(api.checkText('甲,乙\n2,3\n1,0',{claim:'甲的平均值高于乙。'}).answer,'甲与乙的平均值相同。');
 equal(api.checkText('甲,乙\n2,3\n1,0',{claim:'甲每一项都高于乙。'}).answer,'甲在 2 项中有 1 项高于乙。');
 equal(api.checkText('Alpha,Beta\n2,3\n1,0',{claim:'Alpha is always higher than Beta.'}).answer,'Alpha is higher than Beta in 1 of 2 cases.');
 assert.throws(()=>api.checkText('甲,乙\n1%,2',{claim:'甲每次都高于乙。'}),/百分数/);n++;
 assert.throws(()=>api.checkText('条件,甲,乙\n同,1,2\n同,2,3',{claim:'甲每次都高于乙。'}),/重名/);n++;
 console.log(JSON.stringify({checks:n,source:'fictional inputs + API + CLI',office,example:'7/8',status:'passed'}));
})().catch(e=>{console.error(e.message,e.stack?.split('\n').slice(-3).join('\n'));process.exitCode=1});
