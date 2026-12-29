/* A lazy, explicitly requested, offline Chinese encoder. No service or account. */
(function(root){
'use strict';
function runBGE(){
  // This function runs in its own dedicated worker with ORT above it.
  const bytes=s=>{const raw=atob(s), data=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++) data[i]=raw.charCodeAt(i); return data;};
  let vocab, session;
  function split(input){
    // BERT BasicTokenizer, Chinese, lowercase=false. Handle Han, punctuation, controls.
    const tokens=[]; let word='';
    const flush=()=>{if(word)tokens.push(word);word='';};
    for(const ch of input){
      if(/[\t\r\n\p{Zs}]/u.test(ch)){flush();continue;}
      if(/[\u0000\uFFFD\p{C}]/u.test(ch))continue;
      if(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{2a6df}\u{2a700}-\u{2b73f}\u{2b740}-\u{2b81f}\u{2b820}-\u{2ceaf}\u{2f800}-\u{2fa1f}\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e\p{P}]/u.test(ch)){
        flush();tokens.push(ch);
      }else word+=ch;
    }
    flush();return tokens;
  }
  function wordpiece(word){
    if(vocab.has(word)) return [vocab.get(word)];
    const chars=Array.from(word), ans=[];
    if(chars.length>100)return [100];
    let start=0;
    while(start<chars.length){
      let end=chars.length, t;
      while(end>start){
        t=vocab.get((start?'##':'')+chars.slice(start,end).join(''));
        if(t!==undefined)break;end--;
      }
      if(end===start)return [100];
      ans.push(t);start=end;
    }
    return ans;
  }
  function ids(s){
    const body=[];
    for(const w of split(s)){
      body.push(...wordpiece(w));
      if(body.length>=126)break;
    }
    return [101,...body.slice(0,126),102];
  }
  async function init(data){
    vocab=new Map(data.vocab.map((s,i)=>[s,i]));
    const asModule=src=>URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
    const moduleURL=asModule(data.mod);
    // Blob modules have no relative file base. Supply Emscripten with a name.
    // The actual binary is always passed through wasmBinary before construction.
    const libURL=asModule('import make from '+JSON.stringify(moduleURL)+'; export default o=>make({...o,locateFile:()=>"ort-wasm-simd-threaded.wasm"});');
    try{
      ort.env.logLevel='error';
      ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
      ort.env.wasm.wasmPaths={mjs:libURL};
      ort.env.wasm.wasmBinary=bytes(data.wasm);
      const onnx=bytes(data.onnx);
      session=await ort.InferenceSession.create(onnx,{
        executionProviders:['wasm'],graphOptimizationLevel:'all',executionMode:'sequential'
      });
      if(!session.inputNames.includes('input_ids')||!session.outputNames.includes('last_hidden_state'))throw Error('Unexpected BERT graph');
    }finally{URL.revokeObjectURL(libURL);URL.revokeObjectURL(moduleURL);}
  }
  async function one(s){
    const tokens=ids(s), n=tokens.length;
    const tensor=v=>new ort.Tensor('int64',BigInt64Array.from(v,BigInt),[1,n]);
    const feeds={input_ids:tensor(tokens),attention_mask:tensor(Array(n).fill(1))};
    if(session.inputNames.includes('token_type_ids'))feeds.token_type_ids=tensor(Array(n).fill(0));
    const results=await session.run(feeds);
    const hidden=results.last_hidden_state;
    if(hidden.dims[2]!==512)throw Error('Unexpected output size');
    const v=hidden.data.slice(0,512);
    for(const t of [...Object.values(results),...Object.values(feeds)])t.dispose?.();
    let norm=0;for(const x of v)norm+=x*x;norm=Math.sqrt(norm);
    if(!Number.isFinite(norm)||norm<1e-6)throw Error('Invalid vector');
    for(let i=0;i<v.length;i++)v[i]/=norm;
    return v;
  }
  self.onunhandledrejection=e=>{postMessage({fatal:String(e.reason?.message||e.reason)});};
  self.onmessage=async e=>{
    const {raw,texts,id}=e.data;
    try{
      if(raw){
        await init(raw);
        postMessage({id,ready:true,inputs:session.inputNames,outputs:session.outputNames,
          tokenCheck:ids('雨停了，雨量 2.5 mm。')});
        return;
      }
      const vectors=[];
      for(let j=0;j<texts.length;j++){
        vectors.push(await one(texts[j]));
        if((j+1)%6===0||j===texts.length-1)postMessage({id,progress:j+1,total:texts.length});
      }
      postMessage({id,vectors},vectors.map(v=>v.buffer));
    }catch(err){postMessage({id,error:String(err?.message||err).slice(0,350)});}
  };
}
let worker=null, ready=null, loader=null, serial=0, epoch=0;
const pending=new Map();
function close(){
  epoch++;
  if(worker)worker.terminate();
  worker=null;ready=null;
  for(const job of pending.values()){clearTimeout(job.timer);job.reject(Error('已取消本次查找'));}
  pending.clear();
}
function dispatch(message,progress){
  return new Promise((resolve,reject)=>{
    const id=++serial;
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('本地模型超时'));close();},60000);
    pending.set(id,{resolve,reject,timer,progress});
    worker.postMessage({...message,id});
  });
}
function loadData(){
  if(root.BGE_DATA)return Promise.resolve(root.BGE_DATA);
  if(!loader)loader=new Promise((resolve,reject)=>{
    const s=document.createElement('script');
    s.src=root.BGE_PATH||'assets/bge-zh.js';s.async=true;
    s.onload=()=>{s.remove();if(root.BGE_DATA)resolve(root.BGE_DATA);else{loader=null;reject(Error('模型文件不完整'));}};
    s.onerror=()=>{s.remove();loader=null;reject(Error('找不到本地模型文件 assets/bge-zh.js'));};
    document.head.appendChild(s);
  });
  return loader;
}
function start(){
  if(ready)return ready;
  const stamp=epoch;
  ready=loadData().then(pack=>{
    if(stamp!==epoch)throw Error('已取消本次查找');
    const url=URL.createObjectURL(new Blob([pack.ort,'\n;(',runBGE.toString(),')();'],{type:'text/javascript'}));
    try{worker=new Worker(url);}finally{URL.revokeObjectURL(url);}
    worker.onmessage=e=>{
      const m=e.data, job=pending.get(m.id);
      if(m.fatal){for(const j of pending.values()){clearTimeout(j.timer);j.reject(Error(m.fatal));}pending.clear();close();return;}
      if(!job)return;
      if(m.progress){job.progress?.(m.progress,m.total);return;}
      clearTimeout(job.timer);pending.delete(m.id);
      if(m.error)job.reject(Error(m.error));else job.resolve(m);
    };
    worker.onerror=e=>{
      for(const job of pending.values()){clearTimeout(job.timer);job.reject(Error(e.message||'模型启动失败'));}
      pending.clear();close();
    };
    const {wasm,mod,onnx,vocab}=pack;
    return dispatch({raw:{wasm,mod,onnx,vocab}});
  }).catch(err=>{if(stamp===epoch)close();throw err;});
  return ready;
}
async function embed(texts,progress){
  const stamp=epoch;
  await start();
  if(stamp!==epoch)throw Error('已取消本次查找');
  return (await dispatch({texts},progress)).vectors;
}
root.LocalBGE={start,embed,close};
})(globalThis);
