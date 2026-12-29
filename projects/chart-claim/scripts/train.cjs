'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const base=path.resolve(__dirname,'..'),scope=require('../src/scope.js');
const raw=fs.readFileSync(path.join(__dirname,'scope-data.txt'),'utf8').replace(/\r\n/g,'\n');
const training=[],w=Object.create(null),b=[0,0,0,0];
for(const line of raw.trim().split(/\r?\n/)){
 if(!line.trim()||line.startsWith('#'))continue;
 const [label,text]=line.split('\t');
 if(!text)throw Error(line);
 for(const s of text.split('|')){
  const a=scope.features(s);
  training.push([scope.labels.indexOf(label),a]);
  for(const f of a)w[f]??=[0,0,0,0];
 }
}
let state=12282026;
const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
for(let epoch=0;epoch<84;epoch++){
 for(let i=training.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[training[i],training[j]]=[training[j],training[i]]}
 for(const [label,v] of training){
  const z=b.slice(),scale=1/Math.sqrt(v.length);
  for(const f of v)for(let k=0;k<4;k++)z[k]+=w[f][k]*scale;
  const p=z.map(Math.exp),t=p.reduce((a,x)=>a+x);
  for(let k=0;k<4;k++){
   const g=(Number(k===label)-p[k]/t)*.54/Math.sqrt(1+epoch/28);
   b[k]+=g*.04;
   for(const f of v)w[f][k]+=g*scale;
  }
 }
 for(const key of Object.keys(w))for(let k=0;k<4;k++)w[key][k]*=.993;
}
const round=x=>+x.toFixed(5);
const obj={labels:scope.labels,bias:b.map(round),weights:Object.fromEntries(Object.entries(w).map(([f,a])=>[f,a.map(round)])),n:training.length,
 training_sha256:crypto.createHash('sha256').update(raw).digest('hex'),seed:12282026};
const blob=JSON.stringify(obj)+'\n';
fs.writeFileSync(path.join(base,'src/weights.json'),blob);
console.log('Softmax SGD, 84 epochs',obj.n,'expressions',Object.keys(w).length,'features',Buffer.byteLength(blob),'bytes');
