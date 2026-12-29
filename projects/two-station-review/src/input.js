'use strict';
const PairInput=(()=>{
 const FS=1024,MAX=32*1024*1024;
 const numeric=/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
 function requireOK(ok,why){if(!ok)throw new Error(why);}
 function assertData(x,n){
   requireOK(x&&x.length===2,'需要 H1 和 L1 两列。');
   for(const z of x){
     requireOK(z.length===n,'两列必须是同一采样率的完整记录。');
     let max=0,min=Infinity,hi=-Infinity,zeros=0;
     for(const y of z){
       requireOK(Number.isFinite(y),'两列都需要有限数值。');
       max=Math.max(max,Math.abs(y));min=Math.min(min,y);hi=Math.max(hi,y);
       zeros=y===0?zeros+1:0;
       requireOK(zeros<Math.ceil(n/32/4),'连续 0 达到 0.25 秒，请检查缺数或补零。');
     }
     requireOK(max>1e-90&&max<1e60&&hi>min,'有一列恒定或量级不适合分析。');
   }
 }
 function kaiser(step){
   // Symmetric low-pass, 20 * step + 1 taps, beta 5, unity DC gain.
   function i0(z){
     let y=1,term=1;
     for(let k=1;k<22;k++){term*=z*z/(4*k*k);y+=term;}
     return y;
   }
   const n=10*step,coef=new Float64Array(2*n+1);
   let norm=0;
   for(let j=-n;j<=n;j++){
     const t=Math.PI*j/step;
     const v=(j?Math.sin(t)/t:1)*i0(5*Math.sqrt(1-(j/n)**2));
     coef[j+n]=v;norm+=v;
   }
   return coef.map(x=>x/norm);
 }
 function down(raw,fs){
   const step=fs/FS;
   if(step===1)return Float64Array.from(raw);
   const taps=kaiser(step),n=10*step,out=new Float64Array(32*FS);
   for(let i=0;i<out.length;i++){
     const center=i*step;
     for(let j=Math.max(-n,-center);j<=Math.min(n,raw.length-1-center);j++)
       out[i]+=raw[center+j]*taps[n+j];
   }
   return out;
 }
 function fromChannels(raw,fs,gps=null,model=null,kind='csv'){
    requireOK([1024,2048,4096,8192,16384].includes(fs),'采样率须为 1024、2048、4096、8192 或 16384 Hz。');
    requireOK(gps===null||Number.isFinite(gps)&&gps>=0&&gps<=1e10,'起点 GPS 秒无效。');
    assertData(raw,32*fs);
    return {raw,fs,x:raw.map(v=>down(v,fs)),gps,model,kind};
 }
 function csv(s,fs,gps=null){
   const lines=s.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
   const hdr=lines[0].toUpperCase().split(',').map(x=>x.trim());
   requireOK(hdr.length===2&&hdr.includes('H1')&&hdr.includes('L1'),'表头应为 H1,L1，两列同步值。请先移除时间列。');
   requireOK([1024,2048,4096,8192,16384].includes(fs),'请选择源文件的采样率。');
   requireOK(lines.length-1===32*fs,'读到 '+(lines.length-1)+' 行。'+fs+' Hz 数据需要 '+(32*fs)+' 行（32 秒）。请核对采样率。');
   const raw=[new Float64Array(32*fs),new Float64Array(32*fs)];
   for(let i=1;i<lines.length;i++){
      const fields=lines[i].split(',');
      requireOK(fields.length===2,'第 '+(i+1)+' 行需要两个数。');
      for(let m=0;m<2;m++){
        const t=fields[m].trim();
        requireOK(t&&numeric.test(t)&&Number.isFinite(+t),'第 '+(i+1)+' 行有缺失值或非法数字。不要用 0 补齐。');
        raw[hdr[m]==='H1'?0:1][i-1]=+t;
      }
   }
   return fromChannels(raw,fs,gps);
 }
 function bundle(text){
   const b=JSON.parse(text);
   requireOK(b?.format==='pair-aframe-v1'&&b.rate===2048&&Array.isArray(b.channels)&&b.channels.length===2&&b.channels.every(Array.isArray),
       '请选择由 model/aframe.py 导出的记录。复查摘要不包含原始波形。');
   const m=b.model;
   const list=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(i=>Number.isFinite(i)&&Math.abs(i)<1e6);
   requireOK(m&&list(m.track,2048)&&list(m.shifts,11)&&list(m.scores,11)&&m.shifts.join(',')==='-204,-123,-41,-20,-10,0,10,20,41,123,204'
      &&m.hash==='ee1d1b47d622b008ec4fce39476239876af175fbfe3c3526819ad976b9699d3e'
      &&Number.isFinite(m.probeSec)&&m.probeSec>=7&&m.probeSec<=25,'模型曲线、版本标记或时间轴不完整。');
   const data={track:m.track,probeSec:m.probeSec,shifts:m.shifts,scores:m.scores,hash:m.hash};
   return fromChannels(b.channels,b.rate,b.gps,data,'aframe-record');
 }
 function encode(pair,start=0,end=pair.raw[0].length/pair.fs,withTime=false){
   const n=pair.raw[0].length,a=Math.max(0,Math.ceil(pair.fs*start)),b=Math.min(n,Math.ceil(pair.fs*end));
   requireOK(a<b&&b<=n,'导出的区间为空。');
   const rows=[withTime?'seconds,H1,L1':'H1,L1'];
   for(let i=a;i<b;i++)rows.push((withTime?i/pair.fs+',':'')+pair.raw[0][i]+','+pair.raw[1][i]);
   return rows.join('\n')+'\n';
 }
 return {csv,bundle,fromChannels,encode,down,kaiser,MAX};
})();
if(typeof module!=='undefined')module.exports=PairInput;
