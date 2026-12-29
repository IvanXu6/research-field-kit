import {readTracks} from './source.mjs';
import {canConform,conform} from './mp4.mjs';
import {draw,at,clamp} from './edit.mjs';

const stopped=()=>new DOMException('停止','AbortError');
export const isStopped=e=>e?.name==='AbortError';
export function waitEvent(node,type,signal,ms=18000){
  return new Promise((ok,no)=>{
    const stop=()=>{clean();no(stopped())};
    const bad=()=>{clean();no(Error('无法读取画面。请试用普通的 H.264 MP4。'))};
    const good=()=>{clean();ok()};
    const timer=setTimeout(bad,ms);
    const clean=()=>{
      node.removeEventListener(type,good);node.removeEventListener('error',bad);
      signal?.removeEventListener('abort',stop);clearTimeout(timer);
    };
    if(signal?.aborted)return stop();
    node.addEventListener(type,good);node.addEventListener('error',bad);
    signal?.addEventListener('abort',stop,{once:true});
  });
}
export async function seek(v,t,signal){
  if(signal?.aborted)throw stopped();
  const s=clamp(t/1000,0,Math.max(0,v.duration-.001));
  if(!v.seeking&&v.readyState>=2&&Math.abs(v.currentTime-s)<.002)return;
  const waiting=waitEvent(v,'seeked',signal);
  v.currentTime=s;
  await waiting;
}
export function freeVideo(v){
  v.pause();v.removeAttribute('src');v.load();
}
export async function openVideo(file,signal){
  if(!file?.size||file.size>256*1024*1024)throw Error('请选择不超过 256 MB 的视频。长访谈可以先截一小段。');
  const url=URL.createObjectURL(file),video=document.createElement('video');
  video.preload='auto';video.playsInline=true;
  try{
    const ready=waitEvent(video,'loadeddata',signal);
    video.src=url;
    await ready;
    const duration=Math.round(video.duration*1000),w=video.videoWidth,h=video.videoHeight;
    if(!Number.isFinite(duration)||duration>600000||duration<1500)throw Error('请选 1.5 秒到 10 分钟的片段。');
    if(!w||!h||w/h<1.24||w/h>2.65)throw Error('请用横屏视频，两个人一左一右坐在同一幅画面里。');
    return {url,video,file,duration,w,h,close:()=>{freeVideo(video);URL.revokeObjectURL(url)}};
  }catch(e){freeVideo(video);URL.revokeObjectURL(url);throw e}
}
export async function demoFile(signal){
  const response=await fetch('../examples/moving.mp4',{signal});
  if(!response.ok)throw Error('找不到试剪片。请解压完整文件夹再打开。');
  return new File([await response.blob()],'搬走那天.mp4',{type:'video/mp4'});
}

export function analyze(source,progress,signal,range){
  return new Promise((ok,no)=>{
    const {file,video,duration,w,h}=source;
    const worker=new Worker('./scan.js');
    let finished=false,watch=null,nextTime=range?.[0]??0,count=0;
    const limit=range?.[1]??duration;
    const end=(err,result)=>{
      if(finished)return;
      finished=true;clearTimeout(watch);
      worker.terminate();
      signal.removeEventListener('abort',stop);
      if(err)no(err);else ok(result);
    };
    function stop(){end(stopped())}
    const tick=()=>{clearTimeout(watch);watch=setTimeout(()=>end(Error('画面读取超时。请换一段视频，或手动加特写。')),45000)};
    if(signal.aborted)return stop();
    signal.addEventListener('abort',stop,{once:true});tick();
    worker.onerror=()=>end(Error('无法启动检测。请在新版 Edge 或 Chrome 中打开，开启浏览器的图形加速。'));
    worker.onmessage=async ({data})=>{
      if(finished)return;
      try{
        tick();
        if(data.type==='failure')return end(Error('这台浏览器没能运行本机模型。请用新版 Edge 或 Chrome，也可以手动加特写。'));
        if(data.type==='done')return end(null,data);
        if(data.type==='progress'||data.type==='ready')return progress(data.ms||0,data.count||0,'index');
        // The slow path uses the browser's normal demuxer for WebM, MOV, etc.
        if(data.type==='usePlayer'||data.type==='next'){
          if(nextTime>=limit)return worker.postMessage({type:'finish'});
          const t=nextTime;nextTime+=125;
          await seek(video,t,signal);
          const frame=await createImageBitmap(video);
          if(finished){frame.close();return}
          worker.postMessage({type:'picture',frame,t},[frame]);
          if(++count%4===1)progress(t,count,'player');
        }
      }catch(e){end(e)}
    };
    worker.postMessage({type:'scan',file,duration,w,h,range});
  });
}

export async function thumbs(source,items,frame,signal,emit){
  if(!items.length)return;
  const video=document.createElement('video');
  video.muted=true;video.preload='auto';video.playsInline=true;
  const canvas=document.createElement('canvas');canvas.width=184;canvas.height=104;
  const ctx=canvas.getContext('2d',{alpha:false});
  try{
    const loaded=waitEvent(video,'loadeddata',signal);
    video.src=source.url;await loaded;
    for(const p of items){
      await seek(video,p.t,signal);
      if(signal.aborted)break;
      draw(ctx,video,p.side,frame);
      emit(p.id,canvas.toDataURL('image/webp',.79));
    }
  }finally{freeVideo(video)}
}

export async function exportTracks(source){
  if(!globalThis.VideoEncoder||!globalThis.VideoDecoder)return null;
  try{
    const tracks=readTracks(await source.file.arrayBuffer(),source.duration);
    return (await canConform(tracks))?tracks:null;
  }catch{return null}
}
export async function render(source,tracks,plan,progress,signal){
  if(!tracks)throw Error('本片可导出剪法和时间标记。若需要 MP4，请换成带 AAC 原声的 H.264 MP4。');
  const canvas=document.createElement('canvas');
  canvas.width=1280;canvas.height=720;
  const ctx=canvas.getContext('2d',{alpha:false});
  try{
    return await conform({...source,tracks},canvas,
      (t,frame)=>draw(ctx,frame,at(plan,t),plan.frame),progress,signal);
  }catch(e){
    if(isStopped(e))throw e;
    throw Error('本次视频编码没有完成。仍可保存剪法和时间标记。');
  }
}
export function download(contents,name){
  const blob=contents instanceof Blob?contents:new Blob([contents],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;a.hidden=true;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}

