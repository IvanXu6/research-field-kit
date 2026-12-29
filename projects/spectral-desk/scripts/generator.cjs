/* Teaching fixtures drawn from analytic functions. No measured spectra.
   Two smooth disturbances chosen to preserve tristimulus white nearly exactly. */
'use strict';
const nm=Array.from({length:81},(_,i)=>380+i*5);
const gauss=(w,c,s)=>Math.exp(-.5*((w-c)/s)**2);
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
function prng(seed){
  let state=seed>>>0;
  return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296};
}
const curve=(fn)=>nm.map(fn);
function materials(seed,count){
  const rnd=prng(seed);
  return Array.from({length:count},()=>{
    const base=.028+rnd()**2*.42;
    const bands=Array.from({length:3},(_,i)=>[445+i*94+(rnd()-.5)*56,24+rnd()*39,rnd()**2*.67]);
    const mark=[410+rnd()*280,10+rnd()*15,.24*rnd()-.1];
    return curve(w=>Math.min(.96,Math.max(.012,[...bands,mark].reduce((v,[c,s,h])=>v+h*gauss(w,c,s),base))));
  });
}
function lamps(seed=33){
  const C=require('../app/color.js');
  const observer=require('../reference/observer.js').get();
  const white=curve(w=>.86+.25*gauss(w,454,66)+.14*gauss(w,623,83));
  const rnd=prng(seed);
  const full=a=>Array.from({length:401},(_,i)=>C.interpolate(a,nm,380+i));
  const orth=[];
  // Build a basis for white sensitivity on the 5 nm source grid, including interpolation.
  for(let c=0;c<3;c++){
    const v=nm.map((_,i)=>dot(full(nm.map((_,j)=>+(i===j))),observer.slice(20,421).map(r=>r[c])));
    for(const q of orth){const d=dot(v,q);v.forEach((x,i)=>v[i]-=d*q[i])}
    orth.push(v.map(a=>a/Math.sqrt(dot(v,v))));
  }
  const variant=()=>{
    const bumps=Array.from({length:10},()=>[410+280*rnd(),10+35*rnd(),rnd()*2-1]);
    const v=curve(w=>bumps.reduce((a,[c,s,h])=>a+h*gauss(w,c,s),0));
    for(const q of orth){const d=dot(v,q);v.forEach((x,i)=>v[i]-=d*q[i])}
    const scale=Math.min(.95/-Math.min(...v),1.7/Math.max(...v.map(Math.abs)));
    return v.map((a,i)=>white[i]+scale*a);
  };
  return [white,variant(),variant()];
}
function readings(reflectances){
  const responses=[[610,38],[536,32],[454,29]].map(([c,s])=>curve(w=>gauss(w,c,s)));
  return reflectances.map(r=>responses.map(q=>255*dot(q,r)/q.reduce((a,b)=>a+b,0)));
}
const value=x=>String(+x.toFixed(7));
function table(ids,arr){
  return ['nm,'+ids.join(','),...nm.map((w,i)=>[w,...arr.map(a=>value(a[i]))].join(','))].join('\n')+'\n';
}
function rgb(ids,arr){
  return 'id,r,g,b\n'+readings(arr).map((a,i)=>[ids[i],...a.map(value)].join(',')).join('\n')+'\n';
}
const lightNames=['原灯','甲灯','乙灯'];
const calibration=materials(450,60),card=calibration.map((_,i)=>'C'+String(i+1).padStart(2,'0'));
const cal={calibration:table(card,calibration),rgb:rgb(card,calibration)};
module.exports={nm,materials,lamps,lightNames,table,rgb,cal};
