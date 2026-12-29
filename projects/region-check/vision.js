/* All computations operate on local RGB bytes. No server. */
'use strict';
window.Vision=(()=>{
 const S=224,L=S*S;
 function vector(pixels,box){
   const {width,height,data}=pixels, [l,t,r,b]=box;
   const dx=Math.floor((r-l)/4),dy=Math.floor((b-t)/4);
   const axis=(a,b)=>Array.from({length:S},(_,i)=>{
     const x=Math.max(a,Math.min(b-1,a+(i+.5)*(b-a)/S-.5)),j=Math.floor(x);
     return [j,Math.min(b-1,j+1),x-j];
   });
   const xs=axis(Math.max(0,l-dx),Math.min(width,r+dx)),ys=axis(Math.max(0,t-dy),Math.min(height,b+dy));
   const rgb=new Float32Array(L*3),hist=new Float64Array(512);
   for(let y=0;y<S;y++){
     const [top,bot,v]=ys[y],a=top*width,b=bot*width;
     for(let x=0;x<S;x++){
       const [left,right,u]=xs[x],i=y*S+x;
       let bin=0;
       for(let c=0;c<3;c++){
         const xx=(data[4*(a+left)+c]*(1-u)+data[4*(a+right)+c]*u)*(1-v)+(data[4*(b+left)+c]*(1-u)+data[4*(b+right)+c]*u)*v;
         rgb[i+c*L]=xx;
         bin=bin*8+(rgb[i+c*L]>>5);
       }
       hist[bin]++;
     }
   }
   for(let i=0;i<512;i++)hist[i]=Math.sqrt(hist[i]/L);
   return {rgb,hist};
 }
 function cosine(a,b){
   let dot=0,na=0,nb=0;
   for(let i=0;i<a.length;i++){dot+=a[i]*b[i];na+=a[i]**2;nb+=b[i]**2}
   return dot/Math.sqrt(na*nb);
 }
 function scores(features){return features.slice(1).map(x=>cosine(features[0],x))}
 function regionWorker(){
   let net;
   const source=js=>URL.createObjectURL(new Blob([js],{type:'text/javascript'}));
   const unpack=chunks=>{
     const blocks=chunks.map(s=>{
       if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(s);
       const binary=atob(s),data=new Uint8Array(binary.length);
       for(let i=0;i<binary.length;i++)data[i]=binary.charCodeAt(i);
       return data;
     });
     const data=new Uint8Array(blocks.reduce((n,b)=>n+b.length,0));
     let j=0;for(const b of blocks){data.set(b,j);j+=b.length}
     return data;
   };
   const checked=async(chunks,hash)=>{
     const bytes=unpack(chunks);
     const sig=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
     if(sig!==hash)throw Error('本地模型文件不完整');
     return bytes;
   };
   async function init(data){
     const raw=source(data.mod);
     const lib=source('import make from '+JSON.stringify(raw)+'; export default o=>make({...o,locateFile:()=>"ort-wasm-simd-threaded.wasm"});');
     try{
       ort.env.logLevel='error';
       ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
       ort.env.wasm.wasmPaths={mjs:lib};
       ort.env.wasm.wasmBinary=await checked(data.wasm,data.wasmHash);
       if(!['04b17d735749382382582c184b95a5c1962463fb17552e56ede604e9672ca367',
         '21b6ba8fc56a415cb11c3b1bec6c6d9471a64535132e612c758c447c6f4c1a65'].includes(data.weightHash))throw Error('未核对的模型');
       const weights=await checked(data.weights,data.weightHash);
       net=await ort.InferenceSession.create(weights,{executionProviders:['wasm'],graphOptimizationLevel:'all',executionMode:'sequential'});
       if(net.inputNames[0]!=='rgb'||!net.outputNames.includes('cls'))throw Error('模型接口不符');
     }finally{URL.revokeObjectURL(lib);URL.revokeObjectURL(raw)}
   }
   self.onmessage=async e=>{
     const {id,data,items}=e.data;
     try{
       if(data){await init(data);postMessage({id,ready:true});return}
       const results=[];
       for(const a of items){
         const tensor=new ort.Tensor('float32',a,[1,3,224,224]);
         const out=await net.run({rgb:tensor},['cls']);
         const v=out.cls.data.slice();
         if(v.length!==384||!v.every(Number.isFinite))throw Error('无效的视觉结果');
         results.push(v);tensor.dispose?.();out.cls.dispose?.();
         postMessage({id,step:results.length,size:items.length});
       }
       postMessage({id,results},results.map(x=>x.buffer));
     }catch(err){postMessage({id,error:String(err?.message||err).slice(0,200)})}
   };
 }
 let worker,init,serial=0;
 const jobs=new Map();
 function close(){
   worker?.terminate();worker=null;init=null;
   for(const job of jobs.values()){clearTimeout(job.timer);job.reject(Error('已停止本次计算'))}
   jobs.clear();
 }
 function call(data,progress,transfer=[]){
   const id=++serial;
   return new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>{jobs.delete(id);reject(Error('计算超时'));close()},120000);
     jobs.set(id,{resolve,reject,timer,progress});worker.postMessage({id,...data},transfer);
   });
 }
 async function start(){
   await new Promise((resolve,reject)=>{
     const node=document.createElement('script');
     node.src='./assets/model.js';
     node.onload=()=>{node.remove();resolve()};node.onerror=()=>{node.remove();reject(Error('缺少 assets/model.js'))};
     document.head.appendChild(node);
   });
   const data=window.RegionNet;delete window.RegionNet;
   if(!data?.ort)throw Error('模型包未加载');
   const uri=URL.createObjectURL(new Blob([data.ort,'\n;(',regionWorker.toString(),')();'],{type:'text/javascript'}));
   worker=new Worker(uri);URL.revokeObjectURL(uri);
   worker.onerror=()=>close();
   worker.onmessage=e=>{
     const {id,step,size,error,results}=e.data;
     const job=jobs.get(id);if(!job)return;
     if(step){job.progress?.(step,size);return}
     clearTimeout(job.timer);jobs.delete(id);
     if(error)job.reject(Error(error));
     else job.resolve(results||true);
   };
   delete data.ort;
   return call({data});
 }
 async function infer(items,progress){
   try{
     if(!init)init=start();
     await init;
     return scores(await call({items},progress,items.map(x=>x.buffer)));
   }catch(e){close();throw e}
 }
 return {vector,scores,infer,close};
})();
