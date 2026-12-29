/** Optional browser smoke test helper. It owns a single, disposable profile. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

async function eventually(fn,label='page',timeout=16000){
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){
    if(await fn())return;
    await delay(80);
  }
  throw Error('Timed out waiting for '+label);
}
function binary(){
  const candidates=[
    process.env.SPECTRAL_BROWSER,
    ...[process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(Boolean)
       .flatMap(dir=>['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'].map(f=>path.join(dir,f))),
    ...(process.env.PATH||'').split(path.delimiter).filter(Boolean)
      .flatMap(dir=>['google-chrome','chromium','chromium-browser','chrome','chrome.exe','msedge.exe']
        .map(name=>path.join(dir,name)))
  ];
  const bin=candidates.find(f=>f&&fs.existsSync(f)&&fs.statSync(f).isFile());
  if(!bin)throw Error('Set SPECTRAL_BROWSER to an installed Chrome or Edge executable.');
  return bin;
}
export async function runBrowser(page,test){
  const exe=binary();
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'spectral-ui-'));
  const profile=path.join(tmp,'profile'),downloads=path.join(tmp,'downloads');
  fs.mkdirSync(downloads);
  const child=spawn(exe,[
    '--user-data-dir='+profile,'--headless=new','--no-first-run','--disable-default-apps',
    '--disable-extensions','--disable-sync','--no-default-browser-check','--disable-translate',
    '--disable-background-networking','--disable-component-update','--disable-gpu',
    '--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','about:blank'
  ],{stdio:'ignore',windowsHide:true});
  const ended=once(child,'exit').catch(()=>{});
  let sock,close;
  try{
    const endpoint=path.join(profile,'DevToolsActivePort');
    await eventually(()=>fs.existsSync(endpoint)&&fs.readFileSync(endpoint,'utf8').includes('/devtools/'),'isolated browser',25000);
    const [port,route]=fs.readFileSync(endpoint,'utf8').trim().split(/\r?\n/);
    sock=new WebSocket('ws://127.0.0.1:'+Number(port)+route);
    const queue=new Map();
    let count=0;
    await once(sock,'open');
    const errors=[];
    sock.addEventListener('message',ev=>{
      const msg=JSON.parse(ev.data);
      if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text);
      const pair=queue.get(msg.id);
      if(!pair)return;
      queue.delete(msg.id);
      clearTimeout(pair.timer);
      if(msg.error)pair.reject(Error(msg.error.message));else pair.resolve(msg.result);
    });
    function send(method,params={},sessionId){
      const id=++count;
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('No response to '+method)),25000);
        queue.set(id,{resolve,reject,timer});
        sock.send(JSON.stringify({method,params,id,sessionId}));
      });
    }
    close=()=>send('Browser.close');
    const version=(await send('Browser.getVersion')).product;
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    const call=(method,args)=>send(method,args,sessionId);
    await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
    await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
    await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    async function run(fn,arg=null){
      const resp=await call('Runtime.evaluate',{expression:'('+fn.toString()+')('+JSON.stringify(arg)+')',awaitPromise:true,returnByValue:true,userGesture:true});
      if(resp.exceptionDetails)throw Error(resp.exceptionDetails.exception?.description||resp.exceptionDetails.text);
      return resp.result.value;
    }
    async function size(width,height,mobile=false){
      await call('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
      await call('Emulation.setTouchEmulationEnabled',{enabled:mobile});
      await delay(170);
    }
    async function open(suffix=''){
      await call('Page.navigate',{url:pathToFileURL(path.resolve(page)).href+suffix});
      await delay(220);
      await eventually(()=>run(()=>document.readyState==='complete'&&!!window.__ready),'app ready');
      await run(async()=>{await document.fonts.ready;return true});
    }
    async function click(selector,x=.5,y=.5,touch=false){
      const xy=await run(([selector,x,y])=>{
        const el=document.querySelector(selector);
        if(!el||!el.offsetWidth||el.disabled)throw Error('Unavailable '+selector);
        el.scrollIntoView({block:'nearest',inline:'nearest'});
        const rect=el.getBoundingClientRect();
        return {x:rect.left+x*rect.width,y:rect.top+y*rect.height};
      },[selector,x,y]);
      if(touch){
        await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[xy]});
        await delay(65);await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }else for(const type of ['mousePressed','mouseReleased'])
        await call('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...xy});
      await delay(touch?180:85);
    }
    async function input(selector,file){
      const {root}=await call('DOM.getDocument',{depth:0});
      const {nodeId}=await call('DOM.querySelector',{nodeId:root.nodeId,selector});
      await call('DOM.setFileInputFiles',{nodeId,files:[path.resolve(file)]});
      await delay(170);
    }
    const edit=(selector,value)=>run(([sel,v])=>{
      const el=document.querySelector(sel);
      el.value=v;
      for(const t of ['input','change'])el.dispatchEvent(new Event(t,{bubbles:true}));
    },[selector,value]);
    async function key(key,code){
      for(const type of ['rawKeyDown','keyUp'])await call('Input.dispatchKeyEvent',{key,code:key,windowsVirtualKeyCode:code,type});
      await delay(110);
    }
    async function capture(file){
      const png=await call('Page.captureScreenshot',{format:'png'});
      fs.writeFileSync(file,Buffer.from(png.data,'base64'));
    }
    await test({version,downloads,tmp,run,size,open,click,edit,key,input,capture,eventually,errors});
  }finally{
    if(close&&sock?.readyState===1)await close().catch(()=>{});
    sock?.close();
    await Promise.race([ended,delay(1500)]);
    if(child.exitCode===null&&child.signalCode===null)child.kill();
    await Promise.race([ended,delay(1000)]);
    if(path.dirname(tmp)===path.resolve(os.tmpdir())&&path.basename(tmp).startsWith('spectral-ui-')){
      try{fs.rmSync(tmp,{recursive:true,maxRetries:3,retryDelay:300})}
      catch{console.warn('The browser may still be releasing its temporary profile.')}
    }
  }
}
