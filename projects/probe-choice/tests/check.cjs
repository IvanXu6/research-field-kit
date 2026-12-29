'use strict';
const {test}=require('node:test');
const a=require('node:assert/strict');
const {analyse,validate}=require('../probe.js');
const {spawnSync}=require('node:child_process'),path=require('node:path');
const boxes=require('../examples/boxes.json'),route=require('../examples/routing.json'),blind=require('../examples/blind.json');
function run(...args){return spawnSync(process.execPath,['bin/probe-choice.cjs',...args],{cwd:path.resolve(__dirname,'..'),encoding:'utf8'});}
test('adapting the follow-up beats any fixed pair',()=>{
 const r=analyse(boxes);
 a.deepEqual(r.choice,{first:'size',cost:35,steps:2});
 a.equal(r.single.find(x=>x.works).cost,80);
 a.ok(r.fixed.every(x=>!x.works||x.cost>=85));
 a.equal(analyse(boxes,{size:[60]}).choice.first,'mass');
 a.equal(analyse(boxes,{size:[95]}).choice.first,'ribs');
 a.deepEqual(analyse(boxes,{size:[60],mass:[12]}).actions,['送灯光台']);
});
test('three-way clash survives pairwise checks',()=>{
 const r=analyse(route),t=r.single.find(t=>t.id==='attend').example;
 a.deepEqual(t.values,{attend:[10]});a.equal(t.cases.length,3);
 for(let i=0;i<3;i++){
   const d=structuredClone(route);d.cases.splice(i,1);a.equal(analyse(d).status,'decide');
 }
 a.equal(analyse(route,{attend:[10]}).choice.first,'board');
 a.deepEqual(analyse(route,{attend:[9]}).actions,['竹厅']);
});
test('closed endpoints and reading outside the model',()=>{
 const r=analyse(blind);
 a.equal(r.status,'unresolved');a.deepEqual(r.fixed[0].example.values,{size:[53],mass:[10]});
 a.equal(analyse(blind,{size:[55],mass:[9]}).status,'outside');
 a.equal(analyse(blind,{size:[53],mass:[10]}).status,'unresolved');
 a.equal(analyse(blind,{size:[51]}).status,'decide');
});
test('no step is needed when a common action exists',()=>{
 const d=structuredClone(boxes);
 for(const c of d.cases)c.actions.push('交给同一位值班员');
 const r=analyse(d);
 a.deepEqual(r.actions,['交给同一位值班员']);a.equal(r.choice,null);
});
test('multiple axes required simultaneously and any useful column can separate',()=>{
 const d=structuredClone(blind);
 d.probes[0].columns.push('新列');
 d.cases[0].readings.size.push([-5,-3]);d.cases[1].readings.size.push([-2,-1]);
 a.equal(analyse(d).choice.first,'size');
 a.equal(analyse(d,{size:[55,-4]}).status,'outside');
});
test('invalid fields, reversed endpoints and incoherent observations',()=>{
 const mutations=[
  d=>d.probes[0].id='constructor',d=>d.probes[0].id='toString',
  d=>d.cases[0].readings.mass=[[1,0]],d=>d.probes[0].cost=0,
  d=>d.cases[1].id=d.cases[0].id,d=>d.cases[0].actions=[],
  d=>d.cases[1].readings.size=[[2.2,3]],d=>d.cases[1].readings.size=[[-1,2],[0,1]],
  d=>d.cases[2].readings.mass=[[1,1e10]],d=>d.cases[2].extra='unknown'
 ];
 for(const change of mutations){const d=structuredClone(boxes);change(d);a.throws(()=>validate(d));}
 for(const obs of [{xxx:[0]},{mass:[1],size:[1],scan:[1]},{mass:[null]},{mass:[1,2]},[]])a.throws(()=>analyse(boxes,obs));
});
test('works for 30 possible cases with signed integer ranges',()=>{
 const d={probes:[{id:'slot',cost:2}],cases:Array.from({length:30},(_,i)=>({id:'c'+i,actions:['go'+(i%2)],readings:{slot:[[i-15,i-15]]}}))};
 a.equal(analyse(d).choice.cost,2);a.equal(analyse(d,{slot:[14]}).actions[0],'go1');
 d.cases[29].readings.slot=[[-15,14]];a.equal(analyse(d).status,'unresolved');
});
test('CLI follows examples and distinguishes blocked inputs',()=>{
 const r=run('examples/boxes.json','--observed','examples/first.json');
 a.equal(r.status,0);a.equal(JSON.parse(r.stdout).choice.cost,20);
 a.equal(JSON.parse(run('examples/boxes.json','--observed','examples/both.json').stdout).actions[0],'送灯光台');
 a.equal(run('examples/blind.json').status,2);
 a.equal(run('examples/first.json').status,1);
 a.equal(run('examples/boxes.json','--foo','examples/both.json').status,1);
});
function enumerated(data){
 const {probes:P,cases:C}=data;
 const common=rows=>!rows.length||rows[0].actions.some(x=>rows.every(c=>c.actions.includes(x)));
 // Independent exhaustive observation search, including non-maximal sets.
 function branches(rows,p){
   let out=[rows];
   for(let j=0;j<C[0].readings[p.id].length;j++){
     out=out.flatMap(list=>[0,1,2,3].map(r=>list.filter(c=>{
       const [l,h]=c.readings[p.id][j];return l<=r&&r<=h;
     }))).filter(a=>a.length);
   }
   return out;
 }
 const works=(rows,p)=>branches(rows,p).every(common);
 if(common(C))return {best:0};
 const single=P.map(p=>works(C,p));
 const fixed=[],adaptive=[];
 for(let i=0;i<P.length;i++){
   const p=P[i],b=branches(C,p);
   for(const q of P.slice(i+1))fixed.push(b.every(x=>works(x,q)));
   const worst=Math.max(...b.map(x=>common(x)?0:Math.min(...P.filter(q=>p!==q&&works(x,q)).map(q=>q.cost))));
   adaptive.push(worst+p.cost);
 }
 return {best:Math.min(...adaptive),single,fixed,adaptive};
}
function verifyConflict(input,w){
 const compatible=input.cases.filter(c=>Object.entries(w.values).every(([k,values])=>values.every((x,i)=>{
   const [l,h]=c.readings[k][i];return l<=x&&x<=h;
 })));
 a.ok(compatible.length>1);a.ok(w.cases.every(id=>compatible.some(c=>c.id===id)));
 a.ok(!compatible[0].actions.some(x=>compatible.every(c=>c.actions.includes(x))));
}
test('300 different finite tasks against direct enumeration of every reading',()=>{
 let seed=796245;
 const pick=n=>{seed=Math.imul(seed,1664525)+1013904223>>>0;return Math.floor((seed/2**32)*n);};
 for(let trial=0;trial<300;trial++){
  const probes=Array.from({length:2+pick(3)},(_,k)=>({id:'p'+k,cost:k*10+1+pick(9)}));
  const dims=probes.map(()=>1+pick(2));
  const cases=Array.from({length:2+pick(5)},(_,k)=>{
    const actions=['a','b','c'].filter(()=>pick(2));
    const readings=Object.fromEntries(probes.map((p,i)=>[p.id,Array.from({length:dims[i]},()=>[pick(4),pick(4)].sort((a,b)=>a-b))]));
    return {id:'c'+k,actions:actions.length?actions:['a'],readings};
  });
  const d={probes,cases},r=analyse(d),expected=enumerated(d);
  a.equal(r.status==='decide'?0:(r.choice?.cost??Infinity),expected.best,'trial '+trial);
  if(!expected.best)continue;
  a.deepEqual(r.single.map(x=>x.works),expected.single);
  a.deepEqual(r.fixed.map(x=>x.works),expected.fixed);
  a.deepEqual(r.adaptive.map(x=>x.cost??Infinity),expected.adaptive);
  for(const x of [...r.single,...r.fixed,...r.adaptive])if(x.example){
    verifyConflict(d,x.example);
    for(const y of x.example.second||[])verifyConflict(d,y);
  }
 }
});
