'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const S=require('../app/fixtures.js'), P=require('../lib/png.cjs');
const dir=path.resolve(__dirname,'..','examples');
const render=process.argv.includes('--write');
function put(f,data){
  const file=path.join(dir,f);
  if(render){fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(file,data);return}
  if(f.endsWith('.json'))assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),JSON.parse(data));
  else assert.deepEqual(P.decode(data),P.decode(fs.readFileSync(file)));
}
function manifest(name,ref,target,layout=S.layout()){
  return JSON.stringify({format:'paircheck/input-1',name,reference:ref,
    rounds:[{label:'首拍',synthetic:true,mode:'flat',target,layout}]},null,2)+'\n';
}
for(const [id,label] of [['cloth','布样'],['tags','深灰背签']]){
  put(id+'-a.png',P.encode(S.synth(id,0)));
  put(id+'-b.png',P.encode(S.synth(id,1)));
  put(id+'.json',manifest(label,id+'-a.png',id+'-b.png'));
}
put('cloth-c.png',P.encode(S.synth('still',1)));
put('invalid.json',manifest('点位不齐','cloth-a.png','cloth-b.png',{type:'free',
    reference:{points:[[.1,.2],[.4,.2],[.6,.2],[.9,.2]]},target:{points:[[.1,.2],[.4,.2],[.6,.2],[.9,.2],[.9,.9]]}}));
console.log(render?'Written':'Verified','5 synthetic PNG files and 3 input manifests');
