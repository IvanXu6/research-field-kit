/* Local fit. No external material records or fitted weights. */
(function(g){
'use strict';
const range=n=>Array.from({length:n},(_,i)=>i);
const sum=x=>x.reduce((a,b)=>a+b,0), mean=x=>sum(x)/x.length;
const maxIndex=v=>v.indexOf(Math.max(...v)), winner=v=>Math.abs(v[1]-v[0])<=1e-9?-1:v[1]<v[0]?1:0;
const col=(a,i)=>a.map(row=>row[i]);
const transpose=x=>range(x[0].length).map(j=>col(x,j));
const clip=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const matmul=(v,q)=>q[0].map((_,j)=>v.reduce((s,c,k)=>s+c*q[k][j],0));
const dist=(u,v)=>mean(u.map((x,i)=>(x-v[i])**2));
const kernel=(x,y,w)=>1+dot(x,y)/x.length+Math.exp(-dist(x,y)/(2*w*w));
function predict(raw,m){
  const u=raw.map((c,i)=>(c-m.mean[i])/m.scale[i]);
  const w=m.x.map(p=>kernel(u,p,m.width)),v=matmul(w,m.coef);
  const closest=m.x.map((p,i)=>[dist(p,u),i]).sort((a,b)=>a[0]-b[0]);
  const variants=closest.slice(0,24).map(([,j])=>v.map((y,i)=>clip(y+m.residual[j][i])));
  return {center:v.map(x=>clip(x)),variants,nearest:Math.sqrt(closest[0][0]),range:Math.max(...u.map(Math.abs))};
}
/* Refit a regularized spectral regressor on user-supplied pairs.
   The chosen bandwidth and penalty stay fixed. */
function regression(raw,targets){
  const mu=transpose(raw).map(mean),sd=transpose(raw).map((v,j)=>Math.sqrt(mean(v.map(x=>(x-mu[j])**2))));
  if(sd.some(x=>!Number.isFinite(x)||x<1e-7))throw Error("这张色卡缺少可分辨的颜色，请检查取样位置。");
  const x=raw.map(v=>v.map((c,i)=>(c-mu[i])/sd[i]));
  const width=1.4,ridge=.001;
  const N=x.length;
  const mat=x.map((u,i)=>Float64Array.from(x.map((v,j)=>kernel(u,v,width)+(i===j?ridge:0)).concat(range(N).map(j=>+(i===j)))));
  // The positive-definite ridge makes the principal pivots positive.
  for(let k=0;k<N;k++){
    const r=mat[k],p=r[k];
    if(!(p>1e-12))throw Error("无法校准，请重新检查色卡。");
    for(let j=k;j<2*N;j++)r[j]/=p;
    for(let i=0;i<N;i++)if(i!==k){
      let a=mat[i],v=a[k];
      for(let j=k;j<2*N;j++)a[j]-=v*r[j];
    }
  }
  const coef=mat.map(a=>matmul(a.subarray(N),targets));
  const residual=coef.map((r,i)=>r.map(y=>y/mat[i][N+i]));
  const loo_rmse=Math.sqrt(mean(residual.flat().map(x=>x*x)));
  return {mean:mu,scale:sd,x,width,ridge,coef,residual,loo_rmse};
}
/* Distribution of the maximum over independent regions. No Monte Carlo. */
function distribution(parts,l){
  const sorted=parts.flatMap((p,j)=>p.map(v=>[v[l],j])).sort((a,b)=>a[0]-b[0]);
  const seen=parts.map(()=>0);
  let last=0;
  return sorted.map(([x,j])=>{
    seen[j]++;
    let f=seen.reduce((p,c,i)=>p*c/parts[i].length,1);
    let prob=f-last;last=f;
    return [x,prob];
  }).filter(x=>x[1]>0);
}
const expected=(pmf,a=0)=>sum(pmf.map(([v,p])=>p*Math.max(v,a)));
/* Per-location scenarios are paired across the lamps. The posterior calculation
   assumes independent locations; one reading replaces only one location. */
function assess(calibration,spots,shift,measurement=null){
  const fit=regression(calibration.map(p=>p.rgb),calibration.map(p=>p.spectrum));
  if(!Number.isFinite(fit.loo_rmse)||fit.loo_rmse>.12)throw Error('色卡留一误差超过 0.12。请检查 ID、单位、相机设置和遮挡，暂不选灯。');
  const estimates=spots.map(item=>predict(item.rgb,fit));
  const scenarios=estimates.map(p=>p.variants.map(shift));
  const cost=[0,1].map(k=>expected(distribution(scenarios,k)));
  const average=scenarios.map(x=>transpose(x).map(mean));
  const deviation=scenarios.map((x,i)=>transpose(x).map((col,k)=>Math.sqrt(mean(col.map(a=>(a-average[i][k])**2)))));
  const remain=spots.map((_,i)=>[0,1].map(k=>distribution(scenarios.filter((_,j)=>j!==i),k)));
  const replace=(i,reading)=>[0,1].map(k=>expected(remain[i][k],reading[k]));
  const decisions=scenarios.map((rows,j)=>rows.map(row=>replace(j,row)));
  const value=decisions.map(rows=>Math.max(0,Math.round((Math.min(...cost)-mean(rows.map(v=>Math.min(...v))))*1e12)/1e12));
  const sense=deviation.map(x=>Math.max(...x));
  const suggestion=maxIndex(value),uncertain=maxIndex(sense);
  const points=spots.map((s,i)=>({
    id:s.id,center:estimates[i].center,nearest:estimates[i].nearest,
    outside:estimates[i].nearest>1.5||estimates[i].range>5,
    spread:deviation[i],predicted:average[i],value:value[i],
    possibilities:decisions[i].length,
    wouldSwitch:decisions[i].filter(v=>winner(v)!==winner(cost)).length
  }));
  let updated=null;
  if(measurement){
    const index=spots.findIndex(x=>x.id===measurement.id);
    if(index<0)throw Error('精测文件中的样品名称不在待测名单里。');
    const reading=shift(measurement.spectrum);
    updated={index,id:measurement.id,reading,cost:replace(index,reading)};
  }
  return {sampleCount:calibration.length,looRmse:fit.loo_rmse,width:fit.width,ridge:fit.ridge,
    points,cost,suggestion,uncertain,skip:value[suggestion]<.02,updated};
}
const api={assess,regression,predict,distribution,expected};
if(typeof module!=='undefined')module.exports=api;else g.SpectralFit=api;
})(globalThis);
