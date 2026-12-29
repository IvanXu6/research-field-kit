/* Linear text classifier and a separate rules-only baseline. Browser and Node share these functions. */
(function(G){
'use strict';
const labels=['all','mean','most','other'];
function features(input) {
 const text=String(input).normalize('NFKC').toLowerCase().slice(0,3200);
 const seen=new Set();
 const words=text.match(/[a-z]+|[\u3400-\u9fff]+/g)||[];
 let prev='';
 for(const s of words){
   const zh=/[\u3400-\u9fff]/.test(s);
   if(!zh){seen.add('w'+s);if(prev)seen.add('b'+prev+' '+s);prev=s;}else prev='';
   const v=zh?s:'_'+s+'_';
   for(let n=zh?1:3;n<=(zh?4:5);n++)for(let i=0;i<=v.length-n;i++)seen.add(v.slice(i,i+n));
 }
 return [...seen];
}
function classify(input,model) {
 const z=[0,0,0,0],v=features(input);let n=0;
 for(const x of v){const p=Object.hasOwn(model.weights,x)?model.weights[x]:null;if(!p)continue;
   for(let k=0;k<4;k++)z[k]+=p[k];n++;
 }
 const logits=z.map((s,i)=>model.bias[i]+s/Math.sqrt(Math.max(1,n)));
 const order=[0,1,2,3].sort((a,b)=>logits[b]-logits[a]);
 const gap=logits[order[0]]-logits[order[1]];
 const top=labels[order[0]];
 const accepted=n>=2 && gap>=.70 && top!=='other';
 return {label:accepted?top:'?',top,gap:Math.round(gap*1000)/1000,n};
}
function keyword(t){
 t=String(t).normalize('NFKC').toLowerCase();
 if(/多数|大部分|过半|超过(?:一半|半数)|大半|\b(?:majority|most (?:of |cases|trials|settings|datasets|tasks|benchmarks|metrics|runs|conditions|models|methods|languages)|(?:more than|over) half)\b/.test(t))return 'most';
 if(/平均|均值|\b(?:on (?:the )?average|averaged|averages?|mean)\b/.test(t))return 'mean';
 if(/所有|每[次个一项种轮组]|全部|全程|始终|一律|无一例外|全胜|均(?:优于|高于|低于|超过|领先)|次次|轮轮|各项|各个|都(?:比|高|低|赢|超|领先|优|胜|更|好|不)|\b(all|every|both|each|always|consistently|constantly|best|highest|lowest|across the board)\b/.test(t))return 'all';
 return '?';
}
const api={labels,features,classify,keyword};
if(typeof module==='object'&&module.exports)module.exports=api; else G.Scope=api;
})(globalThis);
