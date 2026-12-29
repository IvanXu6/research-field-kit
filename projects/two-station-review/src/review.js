'use strict';
const StationReview = (function (input,dsp,sim) {
 const fs=1024, half=82, maxLag=10;
 const positions=Array.from({length:2*maxLag+1},(_,k)=>k-maxLag);
 const finite=(v,n)=>{if(!Number.isFinite(v))throw Error(n+' 不是有限数值。');return v;};
 const hi=a=>a.reduce((x,y)=>x.score>=y.score?x:y);
 function source(text,options={}){
   if(typeof text!=='string'||text.length>input.MAX)throw Error('文件需为 32 MiB 以内的文本。');
   const s=text.replace(/^\uFEFF/,'').trim();
   if(s.startsWith('{')){
      if(options.gps!=null||options.rate!=null)throw Error('模型记录自带采样率与起点，请移除外部设置。');
      return input.bundle(s);
   }
   return input.csv(s,options.rate,options.gps);
 }
 function example(opts={}){
   const sample=sim.sample(opts);
   if(sample.raw[0].length!==32*sample.fs)throw Error('复查页只显示 32 秒的示例。');
   return input.fromChannels(sample.raw,sample.fs,null,null,'synthetic-'+(opts.mode||'mix'));
 }
 // Positive lag means that the L1 trace must be moved right to agree with H1.
 function correlation(white,j,lag){
   const [h,l]=white;
   let a=0,b=0,ab=0,aa=0,bb=0;
   for(let k=j-half;k<j+half;k++){
     const x=h[k],y=l[k-lag];
     a+=x;b+=y;ab+=x*y;aa+=x*x;bb+=y*y;
   }
   const n=half*2,den=(aa-a*a/n)*(bb-b*b/n);
   return den>1e-20?Math.max(-1,Math.min(1,(ab-a*b/n)/Math.sqrt(den))):0;
 }
 function probe(white,j) {
   const curve=positions.map(lag=>{
     const r=correlation(white,j,lag);
     return {lag,ms:1000*lag/fs,r,score:Math.abs(r)};
   });
   const best=hi(curve);
   return {sec:j/fs,...best,curve};
 }
 function scan(pair){
   const streams=pair.x.map(dsp.whiten);
   const cells=dsp.contrast(streams);
   const warnings=hi(cells.flat());
   const {white,spec}=dsp.reviewContext(pair.x);
   // 12 s inclusive through 20 s exclusive. Use the same 32 s traces as the detail view.
   const common=[];
   for(let j=12*fs;j<20*fs;j+=4){
     const best=probe(white,j);
     common.push({sec:best.sec,lag:best.lag,ms:best.ms,r:best.r,score:best.score});
   }
   const best=hi(common);
   const raw=[0,1].map(m=>{
     let peak={score:-1};
     for(let j=12*fs;j<20*fs;j++)if(Math.abs(white[m][j])>peak.score)
       peak={site:m?'L1':'H1',sec:j/fs,score:Math.abs(white[m][j])};
     return peak;
   });
   const model=pair.model?{
     hash:pair.model.hash,mean193:Math.max(...pair.model.track),
     peakSec:8+pair.model.track.indexOf(Math.max(...pair.model.track))/128,
     probeSec:pair.model.probeSec,
     shifts:pair.model.shifts.map((d,k)=>({samples:d,ms:d*1000/2048,score:pair.model.scores[k]}))
   }:null;
   for(const v of [warnings.score,best.score,raw[0].score,raw[1].score])finite(v,'峰值');
   return {pair,cells,white,spec,common,summary:{paired:best,contrast:warnings,amplitude:hi(raw),model}};
 }
 function focus(result,sec,lag=null){
   finite(sec,'当前秒数');
   if(sec<.125||sec>31.875)throw Error('中心时刻应在 0.125 到 31.875 秒之间。');
   const j=Math.round(sec*fs);
   const p=probe(result.white,j);
   const selected=lag==null?p.lag:lag;
   if(!Number.isInteger(selected)||Math.abs(selected)>40)throw Error('平移范围为 −40 到 40 个采样点。');
   const r=correlation(result.white,j,selected);
   return {sec:j/fs,start:(j-128)/fs,end:(j+128)/fs,lag:selected,ms:1000*selected/fs,
     r,zero:correlation(result.white,j,0),best:p};
 }
 function report(result,view,note=''){
   if(typeof note!=='string'||note.length>800)throw Error('备注最多 800 字。');
   const {pair,summary}=result;
   const stamp=v=>pair.gps==null?null:pair.gps+v;
   return {format:'pair-review-v1',version:'0.1.0',
     source:{kind:pair.kind,seconds:32,hz:pair.fs,gps:pair.gps},
     settings:{rate:fs,window:[12,20],contrastHz:[24,432],correlationHz:[8,432],
       lagSamples:[-10,10],windowSamples:2*half,stepSamples:4,
       sign:'Positive means L1 shifted right, comparing H1[j] with L1[j-lag].'},
     peaks:summary,
     selection:{...view,startGPS:stamp(view.start),endGPS:stamp(view.end),note},
     caution:'Rankings only. No false-alarm estimate, data-quality flags, veto or detection decision.'};
 }
 function clip(result,view){return input.encode(result.pair,view.start,view.end,true);}
 return {source,example,scan,focus,report,clip,encode:input.encode,simulate:sim.sample,maxBytes:input.MAX};
})(...(typeof module!=='undefined'?[require('./input.js'),require('./dsp.js'),require('./sample.js')]:[PairInput,ReviewDSP,PairSample]));
if(typeof module!=='undefined')module.exports=StationReview;
