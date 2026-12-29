/* The matcher takes only two equally sized lists of local measurements.
   It never receives images, coordinates, file names, tags or example identifiers. */
(function (g) {
  'use strict';
  const sum = a => a.reduce((s,v) => s+v,0);
  const asc = (a,b) => a-b;
  function median(a) {
    const x=a.slice().sort(asc), n=x.length;
    return (x[(n-1)>>1]+x[n>>1])*.5;
  }
  function round(x,p=8) {
    const t=10**p, y=x*t, k=Math.floor(y);
    return (y-k===.5?k+(k&1):Math.round(y))/t;
  }
  const dot=(a,b)=>a.reduce((s,v,k)=>s+v*b[k],0);
  const sub=(a,b)=>a.map((v,k)=>v-b[k]);
  function dist(a,b) {
    let s=0;
    for(let k=0;k<a.length;k++) s+=(a[k]-b[k])**2;
    return Math.sqrt(s);
  }
  function gain(a,b,c,d) {
    let s=0;
    for(let k=0;k<a.length;k++) s-=(a[k]-b[k])*(c[k]-d[k]);
    return s;
  }
  function standard(x,floor=12,balanced=false) {
    const n=x.length, m=x[0].length;
    const centers=x[0].map((_,k)=>x.reduce((s,u)=>s+u[k],0)/n);
    const sd=centers.map((a,k)=>Math.max(floor,Math.sqrt(x.reduce((s,u)=>s+(u[k]-a)**2,0)/n))*(balanced?Math.sqrt(m):1));
    return x.map(row=>row.map((v,k)=>(v-centers[k])/sd[k]));
  }
  function rank(x) {
    return x.map(a=>a.map((v,k)=>x.reduce((s,b)=>s+(b[k]<v?1:b[k]===v?.5:0),0)/x.length));
  }
  // Small positive definite system. Keep the intercept unpenalized.
  function projector(z) {
    const aug=z[0].map((_,i)=>[...z[0].map((_,j)=>
      z.reduce((s,v)=>s+v[i]*v[j],i===j?.4:0)),...z.map(v=>v[i])]);
    for(let i=0;i<3;i++){
      const p=aug[i][i];
      aug[i]=aug[i].map(a=>a/p);
      for(let j=0;j<3;j++) if(i!==j){
        const f=aug[j][i];
        aug[j]=aug[j].map((a,k)=>a-f*aug[i][k]);
      }
    }
    return z.map(x=>z.map((_,j)=>1/z.length+x.reduce((s,v,i)=>s+v*aug[i][j+3],0)));
  }
  function pairs(n) {
    const list=[];
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)list.push([i,j]);
    return list;
  }
  function idx(n,i,j){
    if(j<i) [i,j]=[j,i];
    return i*(2*n-i-1)/2+j-i-1;
  }
  function argmax(xs,d=10){
    let best=-Infinity,pos=-1;
    for(let k=0;k<xs.length;k++){const y=round(xs[k],d); if(y>best){best=y;pos=k}}
    return pos;
  }
  function compare(p,q,floor,list){
    const d=p.map((a,i)=>dist(a,q[i])), med=median(d), scale=med+floor;
    const large=d.map((_,k)=>k).sort((a,b)=>round(d[b],10)-round(d[a],10));
    const gainList=[], both=[],u=[],v=[];
    for(const [i,j] of list){
      const a=dist(p[i],q[j]),b=dist(p[j],q[i]);
      u.push(a);v.push(b);
      gainList.push(gain(p[i],p[j],q[i],q[j]));
      both.push(Math.min(d[i]-a,d[j]-b)/(scale+.5*(a+b)));
    }
    const k=argmax(gainList), r=argmax(both);
    const scores=[d[large[1]]/scale,Math.sqrt(Math.max(0,gainList[k]))/scale,Math.max(0,both[r])].map(v=>round(v));
    return {p,q,d,med,floor,u,v,gain:gainList,ids:[idx(p.length,large[0],large[1]),k,r],scores};
  }
  function guard(modes,list) {
    const {d,u,v,gain,ids}=modes[1], k=ids[1],[a,b]=list[k];
    const med=median(d.filter((_,i)=>i!==a&&i!==b)), s=.09+med;
    const good=h=>{
      const [i,j]=list[h];
      return round(gain[h]-4*s*s)>0 && round(Math.min(d[i]-u[h],d[j]-v[h])-.45*s)>0 &&
             round(Math.max(u[h],v[h])-2.6*s)<=0;
    };
    let alt=-1;
    for(let h=0;h<list.length;h++){
      if(!list[h].includes(a)&&!list[h].includes(b)&&good(h)&&(alt<0||gain[h]>gain[alt]))alt=h;
    }
    const votes=1+[modes[0],modes[2]].filter(m=>m.ids[1]===k&&m.scores[1]>0).length;
    const ok=good(k)&&votes>=2, ask=ok&&alt<0;
    const state=ok?(ask?'pair':'multiple'):gain[k]>Math.max(.12,med)**2||alt>=0?'review':'quiet';
    return {k,tied:gain.some((x,i)=>i!==k&&round(x,10)===round(gain[k],10)),alt,votes,scale:s,state,ask,show:ok?alt<0?[k]:[k,alt]:[],d0:d[a],d1:d[b],u:u[k],v:v[k],gain:gain[k]};
  }
  function flat(x,y){
    if(x.length!==y.length||x.length<4||x.length>144)throw Error('请在两张图上标出相同数量的位置，至少四处。');
    const z=standard(x),t=standard(y),H=projector(z),list=pairs(x.length);
    const acc=H.map(h=>[0,1,2].map(k=>h.reduce((s,v,i)=>s+v*t[i][k],0)));
    const rgb=X=>X.map(c=>c.map(v=>v/255));
    const modes=[[rgb(x),rgb(y),.018],[z,t,.09],[rank(x),rank(y),.035],[acc,t,.09]].map(arr=>compare(...arr,list));
    const ids=modes.flatMap(v=>v.ids), scores=modes.flatMap(v=>v.scores);
    return {list,ids,scores,modes,gate:guard(modes,list)};
  }
// Sample inside each marked item. Array "full" contains 25 x 25 RGB triples.
  function describe(small,full) {
    const central=[0,1,2].map(c=>median(small.map(p=>p[c])));
    const mean=[0,1,2].map(c=>sum(full.map(p=>p[c]))/625);
    const gray=full.map(p=>dot(p,[.299,.587,.114]));
    const grad=[],pattern=[];
    for(const r of [1,2,4]){
      const h=Array(10).fill(0),n=25-2*r;
      const offsets=[1,-24,-25,-26,-1,24,25,26].map(i=>i*r);
      let total=0,sq=0;
      for(let i=r;i<25-r;i++)for(let j=r;j<25-r;j++){
        const k=i*25+j;
        let last=gray[k+offsets[7]]>=gray[k],tr=0,bits=0;
        for(const d of offsets){
          const e=gray[k+d]-gray[k],yes=e>=0;
          bits+=+yes; tr+=+(last!==yes); last=yes;
          total+=Math.abs(e); sq+=e*e;
        }
        h[tr>2?9:bits]++;
      }
      pattern.push(...h.map(v=>Math.sqrt(v/(n*n))));
      grad.push(total/(n*n*8),Math.sqrt(sq/(n*n*8)));
    }
    const ordered=[0,1,2].map(c=>full.map(p=>p[c]).sort(asc));
    const spread=[62,156,468,562].flatMap(i=>ordered.map((v,k)=>v[i]-mean[k]));
    return {central,mean,spread,pattern,grad};
  }
  function textureVector(items) {
    const channels=[['mean',12,1],['spread',7,.55],['pattern',.06,.64],['grad',5,.42]];
    const out=items.map(()=>[]);
    for(const [key,floor,weight] of channels){
      const cols=standard(items.map(v=>v[key]),floor,true);
      cols.forEach((v,i)=>out[i].push(...v.map(x=>x*weight)));
    }
    return out;
  }
  function texture(items1,items2){
    const list=pairs(items1.length);
    const p=textureVector(items1),q=textureVector(items2);
    const d=p.map((v,i)=>dist(v,q[i])), med=median(d);
    const gains=list.map(([i,j])=>gain(p[i],p[j],q[i],q[j]));
    const k=argmax(gains),[a,b]=list[k];
    const u=dist(p[a],q[b]),v=dist(p[b],q[a]),scale=.06+med+.5*Math.max(u,v);
    const score=Math.min(d[a]-u,d[b]-v)/scale;
    const ask=score>.5;
    return {k,tied:gains.some((x,i)=>i!==k&&round(x,10)===round(gains[k],10)),score,scale,ask,state:ask?'pair':gains[k]>.008?'review':'quiet',show:ask?[k]:[],
      d0:d[a],d1:d[b],u,v,gain:gains[k]};
  }
  // Exact order-compatibility test. One hypothesis is "leave the whole board alone".
  // D/2 = least max adjustment per observed 8-bit channel under the rank assumption.
  function envelope(x,y,band=1) {
    const n=x.length,list=[[-1,-1],...pairs(n)],order=[];
    for(let c=0;c<3;c++){
      const idx=x.map((_,i)=>i).sort((a,b)=>x[a][c]-x[b][c]);
      let hi=-1;
      const ends=idx.map(v=>{while(hi+1<n&&x[idx[hi+1]][c]<x[v][c]-2*band)hi++;return hi});
      order.push({idx,ends});
    }
    const mx=new Float64Array(n);
    const cost=list.map(([a,b])=>{
      let m=0;
      for(let c=0;c<3;c++){
        const {idx,ends}=order[c];
        for(let i=0;i<n;i++){
          const j=idx[i],q=y[j===a?b:j===b?a:j][c];
          mx[i]=i===0?q:Math.max(mx[i-1],q);
          if(ends[i]>=0)m=Math.max(m,mx[ends[i]]-q);
        }
      }
      return m/2;
    });
    return {list,cost,n};
  }
  function options({list,cost,n},limit,known=[]) {
    const pos=cost.map((_,i)=>i).filter(k=>{
      if(cost[k]>limit)return false;
      const [a,b]=list[k];
      return known.every(([slot,original])=>(a===slot?b:b===slot?a:slot)===original);
    });
    const counts=Array(n).fill(0);
    for(const k of pos) if(k){const [a,b]=list[k];counts[a]++;counts[b]++}
    const top=counts.indexOf(Math.max(...counts));
    const choices=pos.map(k=>list[k]);
    return {pos,choices,counts,top,common:pos.length>1&&counts[top]===pos.length,id:pos.includes(0)};
  }
  g.MatchBoard={flat,describe,texture,envelope,options,pairs,median,round};
  if(typeof module!=='undefined')module.exports=g.MatchBoard;
})(globalThis);
