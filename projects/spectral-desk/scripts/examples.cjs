#!/usr/bin/env node
'use strict';
// The cases are deliberately selected for a trade-off and a change of decision.
// They are illustrations, not a test set. See docs/INPUT.md.
const fs=require('node:fs'),path=require('node:path');
const {lamps,materials,lightNames,table,rgb,cal}=require('./generator.cjs');
const root=path.resolve(__dirname,'..');
const write=process.argv.slice(2).includes('--write');
function keep(name,text){
  const f=path.join(root,name);
  if(write)fs.writeFileSync(f,text);
  else if(fs.readFileSync(f,'utf8').replaceAll('\r\n','\n')!==text)throw Error('Generated example differs: '+name);
}
const ids=['橄榄','新芽','雾蓝','松绿'];
const leaves=materials(9819,4),petals=materials(321,240);
const samples={
  lamps:table(lightNames,lamps(90)),
  materials:table(['朱红石竹','紫罗兰','青绿石竹'],[petals[186],petals[47],petals[138]]),
  ...cal,
  spots:rgb(ids,leaves),
  reading:table(['松绿'],[leaves[3]]),
  gray:'id,r0,g0,b0,r1,g1,b1\n中灰,120,122,123,111,113,113\n浅灰,201,204,205,174,190,191\n',
  still:'id,r0,g0,b0,r1,g1,b1\n中灰,120,122,123,111,113,113\n浅灰,201,204,205,186,189,190\n',
  all:table(ids,leaves),
  invalid:'nm,釉色\n380,0.19\n385,1.4\n'
};
for(const [name,s] of Object.entries(samples))keep('examples/'+name+'.csv',s);
const {all,invalid,...inApp}=samples;
keep('app/examples.js','/* Generated using scripts/examples.cjs. Synthetic classroom fixtures. */\n'
  +'globalThis.DeskExamples=Object.freeze('+JSON.stringify(inApp,null,2)+');\n');
console.log(write?'Wrote synthetic examples':'Synthetic examples match source',Object.keys(samples).length);
