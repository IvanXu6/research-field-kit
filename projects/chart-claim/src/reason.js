/* Explanations, references and repair checks shared by the view, downloads and tests. */
(function(G){
'use strict';
const node=typeof module==='object'&&module.exports;
const A=node?require('./logic.js'):G.ChartCheck,W=node?require('./words.js'):G.Words;
const names={fix:'需要修改',keep:'成立',ask:'需确认'};
const indices=(e,p)=>e.filter(p).map(q=>q.i);
function key(d,v){
 return v.key===String(v.i+1)?'第 '+(v.i+1)+' '+(d.unit||'项'):v.key;
}
function sign(v){return v==null?'?':v>0?'>':v<0?'<':'=';}
function show(v,n=2){
 if(!v)return '缺测';
 let x=A.canon(v,n);
 if(Number.parseFloat(x)===0&&Number.parseFloat(v)!==0)x=A.canon(v);
 return x;
}
function fitPair(x,v){
 if(v.sign==null)return [v.showA||'缺测',v.showB||'缺测'];
 if(!v.collapsed)return [v.showA,v.showB];
 for(let p=x.places+1;p<=8;p++){
   const a=A.canon(v.a,p,false),b=A.canon(v.b,p,false);
   if(a!==b)return [a,b];
 }
 return [v.a,v.b];
}
function eventText(d,x,i,names=true){
 const v=x.items[i],v2=fitPair(x,v);
 if(!v)return '';
 return (names?d.a+' ':'')+v2[0]+' '+sign(v.sign)+' '+(names?d.b+' ':'')+v2[1];
}
function diff(x,v){
 if(v.sign===null)return '缺测';
 if(v.sign===0)return '相同';
 const n=show(v.delta.replace(/^-/,''),x.places);
 return '相差 '+n+(x.unit?' 个百分点':'');
}
function meanText(d,x){
 if(x.unknown)return '缺少成对的数值';
 if(d.mixed)return '跨指标不合并均值';
 if(x.meanCollapsed)return '均值显示相同，原值之和为 '+x.totalA+' '+sign(x.meanSign)+' '+x.totalB+'。';
 return d.a+' '+x.meanA+' '+sign(x.meanSign)+' '+d.b+' '+x.meanB;
}
function goal(d,c){
 return (c.reversed?d.b:d.a)+' '+W.relation(c.dir,c.strict)+' '+(c.reversed?d.a:d.b);
}
function interpret(d,z,c){
 const x=z.basic,u=c.scan;
 const g={status:c.status,mode:c.mode,targets:[],name:names[c.status],title:'',body:'',criterion:W.dict[c.mode]||'待确认'};
 const unit=d.unit||'项';
 if(c.why){
   g.title=c.scan?.unknown?'还有缺失值':'请确认这句话';
   g.body=c.why;
   if(u?.unknown)g.targets=indices(x.items,t=>t.sign===null);
   return g;
 }
 const eq=c.mode==='equal',avg=eq||c.mode==='mean';
 g.criterion+=(eq?'': ' · '+goal(d,c));
 if(avg){
   g.title=eq?(c.ok?'两个均值相同':'两个均值不同'):c.ok?'平均值这句成立':x.meanSign===0?'两组的平均值相同':'均值方向反了';
   g.body=meanText(d,x)+(x.meanCollapsed?'':'。');
   return g;
 }
 const yes=indices(u.items,v=>v.ok===true),no=indices(u.items,v=>v.ok===false);
 const a=goal(d,c),n=u.size+' '+unit+'中有 '+u.wins+' '+unit;
 const focus=u.first>=0?x.items[u.first]:null;
 g.targets=no;
 if(c.mode==='all'){
  if(c.ok){
   g.title=u.size+' '+unit+'都成立';g.body=a+'。'+(u.tie?'其中 '+u.tie+' '+unit+'两者相同。':'');
  }else{
   const label=key(d,focus);
   g.title=(label===focus.key?'“'+label+'”这一项':label)+(focus.sign===0?'打平了':'方向相反');
   g.body=eventText(d,x,u.first)+'。'+(no.length>1?'共有 '+no.length+' '+unit+'不符合原句。':'只有这'+(unit==='次'?'一次':'一项')+'不符合原句。');
  }
 }else if(c.mode==='count'){
  g.title=c.ok?'次数与原值一致':c.total!==u.size?'总数已经变了':'符合条件的次数变了';
  g.body=n+'符合“'+a+'”。'+(u.tie?'其中有 '+u.tie+' '+unit+'两者相同。':'');
 }else if(c.mode==='most'){
  g.title=u.wins+' / '+u.size+(c.ok?'，超过半数':u.wins*2===u.size?'，刚好一半':'，没有过半');
  g.body='至少要有 '+(Math.floor(u.size/2)+1)+' '+unit+'符合“'+a+'”。';
 }else if(c.mode==='any'){
  g.title=c.ok?'至少有一'+unit+'成立':'没有符合条件的记录';
  g.body=c.ok?key(d,x.items[yes[0]])+'，'+eventText(d,x,yes[0])+'。':n+'符合“'+a+'”。';
  if(c.ok)g.targets=yes;
 }
 return g;
}
function chartData(d){
 const rows=d.which===0?(d.alternate||d.rows.slice(0,d.first)):d.rows;
 return {...d,rows,scopeNoun:d.scopeNoun||'',mixed:d.mixed===true};
}
function compute(d,model){
 const data=chartData(d),z=W.review(data,d.claim,model),x=z.basic;
 const reasons=z.checks.map(q=>interpret(data,z,q));
 const first=status=>reasons.find(r=>r.status===status&&r.targets.length);
 const hot=new Set(reasons.filter(q=>q.status==='fix').flatMap(q=>q.targets));
 const hidden=x.items.find(q=>q.collapsed)?.i;
 const pin=first('fix')?.targets[0]??first('ask')?.targets[0]??hidden??first('keep')?.targets[0]??(data.detail==='round'&&x.size>14?14:x.size-1);
 let safe=!z.ask.length,after=z;
 if(safe&&z.fix.length){
   try{after=W.review(data,z.proposal,model);safe=after.checks.length===z.checks.length&&after.keep.length===after.checks.length&&z.checks.every((q,i)=>q.status!=='keep'||q.s===after.checks[i].s);}
   catch{safe=false;}
 }
 const answer=safe?z.proposal:null;
 return {data,z,x,reasons,hot,pin,hidden,safe,after,answer};
}
function record(q){
 const item={clause:q.s,punctuation:q.end,status:q.status,reason:q.why??null,scope:q.mode,direction:q.dir,strict:q.strict,swap:q.reversed,model:q.ai};
 if(q.scan){
  const r=q.scan;
  Object.assign(item,{wins:r.wins,ties:r.tie,unknown:r.unknown,n:r.size,first_unmet:r.first===-1?null:r.first+1,
    unmet:r.items.filter(v=>v.ok===false).map(v=>v.i+1),candidate:q.change||null});
 }
 return item;
}
function certificate(m,original,focus=m.pin){
 const {data:d,z,x,reasons,safe,after,answer}=m;
 const source={file:d.filename||null,location:d.source,series:[d.a,d.b],chart_kind:d.kind,
   view:d.modes?.[d.which],example:d.id,credit:d.credit,links:[d.url,...(d.links||[])].filter(Boolean),
   notes:d.note,trace:d.trace,flags:d.flags};
 const initial=original&&original!==z.raw?original:null;
 return {version:'figure-statement/1',source,status:!safe?'confirm':z.fix.length?'revise':'keep',original:initial,checked:z.raw,answer,
     meaning:{better:d.better||0,mixed:!!d.mixed,places:d.places,metric:d.metric,unit:d.unit,scopeNoun:d.scopeNoun},
     focus:focus+1,input:d.rows.map((v,i)=>({...v,row:i+1})),units:x.unit,n:x.size,missing:x.unknown,
     totals:d.mixed?null:[x.totalA,x.totalB],displayed_means:d.mixed?null:[x.meanA,x.meanB],raw_mean_order:d.mixed?null:sign(x.meanSign),
     clauses:z.checks.map((c,i)=>({...record(c),explanation:reasons[i].body})),
     checked_rewrite:safe?after.checks.map(record):null,
     points:x.items.map(p=>({row:p.i+1,key:p.key,lhs:p.a,rhs:p.b,difference:p.delta,order:sign(p.sign),display_tie_only:p.collapsed}))};
}
const api={compute,names,key,sign,diff,fitPair,eventText,meanText,interpret,chartData,certificate,goal};
if(node)module.exports=api;else G.Reason=api;
})(globalThis);
