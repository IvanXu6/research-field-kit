// A disposable classic worker allows local WASM without blocking playback.
let reader, measure, lib, rows=[];
const send=(type,detail={})=>postMessage({type,...detail});
self.onmessage=async ({data})=>{
  try{
    if(data.type==='scan'){
      lib=await import('./detect.mjs');
      reader=await lib.newReader();
      send('ready');
      try{
        rows=await lib.scanIndexed(data.file,data.duration,reader,(ms,count)=>send('progress',{ms,count}),undefined,data.range);
        send('done',{rows,mode:'index'});
      }catch(e){
        if(e.message!=='usePlayer')throw e;
        measure=lib.sampler(reader,data.w,data.h);
        rows=[];
        send('usePlayer');
      }
    }else if(data.type==='picture'){
      try{rows.push(measure(data.frame,data.t))}
      finally{data.frame.close()}
      send('next');
    }else if(data.type==='finish')send('done',{rows,mode:'player'});
  }catch(e){send('failure',{reason:String(e.message||e).slice(0,180)})}
};

