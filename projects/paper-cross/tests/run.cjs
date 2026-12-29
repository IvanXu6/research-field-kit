'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const kit=require('..'),a=require('../samples/pines.json'),b=require('../samples/peaks.json');
let count=0;
function ok(x){assert.ok(x);count++;}
function eq(x,y){assert.deepEqual(x,y);count++;}
function bad(x){assert.throws(()=>kit.design(x));count++;}
function near(x,y){ok(Math.abs(x-y)<1e-7);}
for(const doc of [a,b]){
  const model=kit.design(doc),s=kit.summary(doc),svg=kit.svg(doc);
  eq(doc,model.spec);
  eq(s.paperMm,[210,297]);
  eq(s.slitLengthMm*2,doc.height);
  ok(svg.includes('width="210mm" height="297mm"'));
  ok(svg.includes('M148 30H198'));
  ok(!/script|href=|<image/.test(svg));
  ok(s.supportMarginMm>3);
  for(const [k,part] of doc.pieces.entries()){
    let sum=0;
    for(let i=1;i<part.profile.length;i++){
      const [y,l,r]=part.profile[i], [yy,ll,rr]=part.profile[i-1];
      sum+=(y-yy)/100*doc.height*(l+r+ll+rr)/2;
    }
    near(s.pieces[k].areaMm2,sum-(doc.height/2)*doc.slot);
    const y=model.cuts[k].map(x=>x[1]);
    eq(Math.max(...y),doc.height);eq(Math.min(...y),0);
    const x=model.cuts[k].map(x=>x[0]+118);
    ok(Math.min(...x)>42&&Math.max(...x)<195);
    if(doc.slot>0){
       const r=doc.slot/2;
       eq(model.cuts[k].filter(p=>Math.abs(p[0])===r&&p[1]===doc.height/2).length,2);
       eq(model.cuts[k].filter(p=>Math.abs(p[0])===r&&p[1]===(k?doc.height:0)).length,2);
    }
  }
}
bad(require('../samples/invalid.json'));
bad({...a,height:100});bad({...a,height:NaN});bad({...a,slot:.02});
bad({...a,slot:2.5});bad({...a,grid:'1'});bad({...a,pieces:a.pieces.slice(0,1)});
bad({...a,title:'illegal\u000b'});bad({...a,title:'\ud800'});
const unsafe=kit.svg({...a,title:'<x/> & "y"'});
ok(!unsafe.includes('<x/>')&&unsafe.includes('&amp;')&&unsafe.includes('&lt;x/&gt;'));
const thin=structuredClone(a);thin.pieces[0].profile=[[0,4,73],[80,4,73],[100,4,4]];
eq(kit.summary(thin).advice,'secure_base');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cross-'));
function cli(code,...args){
 const p=spawnSync(process.execPath,[path.resolve(__dirname,'../bin/draft.cjs'),...args],{cwd:tmp,encoding:'utf8'});
 eq(p.status,code);
 return JSON.parse(p.stdout||p.stderr);
}
try{
 fs.writeFileSync(path.join(tmp,'外部.json'),'\ufeff'+JSON.stringify(b));
 eq(cli(0,'check','外部.json'),kit.summary(b));
 cli(0,'draw','外部.json','--out','out.svg');
 cli(2,'draw','外部.json','--out','out.svg');
 eq(fs.readFileSync(path.join(tmp,'out.svg'),'utf8'),kit.svg(b));
 const invalid=cli(2,'check',path.resolve(__dirname,'../samples/invalid.json'));
 ok(invalid.error.includes('第 2 行'));
 console.log('PASS '+count+' assertions');
} finally {
 for(const f of fs.readdirSync(tmp))fs.unlinkSync(path.join(tmp,f));
 fs.rmdirSync(tmp);
}
