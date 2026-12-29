'use strict';
// A delayed, inverted rising tone in two independent streams. No astrophysical template.
const PairSample=(()=>{
 function generator(seed){
   let a=seed>>>0;
   function rand(){
     a=(a+0x6D2B79F5)>>>0;let t=a;
     t=Math.imul(t^t>>>15,t|1); t^=t+Math.imul(t^t>>>7,t|61);
     return ((t^t>>>14)>>>0)/4294967296;
   }
   return ()=>Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand());
 }
 function sample({seed=617,mode='mix',fs=2048,seconds=32}={}){
   if(!['mix','quiet','pair','single'].includes(mode)||![1024,2048,4096,8192,16384].includes(fs)||![32,96].includes(seconds)
        ||!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('请检查模拟参数。');
   if(seconds===96&&fs!==2048)throw Error('96 秒示例固定为 2048 Hz。');
   const noise=generator(seed),raw=[new Float64Array(fs*seconds),new Float64Array(fs*seconds)];
   const delay=7/1024,ta=16.375,tb=13.625,scale=1e-21,tau=2*Math.PI;
   function chirp(t){
     return 3.8*Math.exp(-.5*(t/.058)**2)*Math.sin(tau*(150*t+335*t*t));
   }
   for(let i=0;i<fs*seconds;i++){
     const t=i/fs-(seconds-32);
     let a=noise(),b=noise();
     if(mode==='mix'||mode==='pair'){
       a+=chirp(t-ta);
       b-=.9*chirp(t-ta+delay);
     }
     if(mode==='mix'||mode==='single'){
       b+=9*Math.exp(-.5*((t-tb)/.023)**2)*Math.sin(tau*86*(t-tb));
       a+=4*Math.exp(-.5*((t-27.25)/.18)**2)*Math.sin(tau*18*(t-27.25));
     }
     raw[0][i]=scale*a;raw[1][i]=scale*b;
   }
   return {raw,fs};
 }
 return {sample};
})();
if(typeof module!=='undefined')module.exports=PairSample;
