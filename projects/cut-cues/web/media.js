import {atLine} from './stories.js';
import {frame,stage,writeLine} from './art.js';
import {canEncode,encode,canConform,conform} from './mp4.js';
import {readTracks} from './source.js';
const $=tag=>document.createElement(tag);
export function stamp(t,full=false){
  const value=Math.floor(Math.max(0,t)), f=s=>String(s).padStart(2,'0');
  const sec=f(Math.floor(value/1000)%60),m=f(Math.floor(value/60000)%60);
  if(!full)return m+':'+sec;
  return f(Math.floor(value/3600000))+':'+m+':'+sec+','+String(value%1000).padStart(3,'0');
}
export function subtitle(lines) {
  return '\ufeff'+lines.map((r,i)=>[i+1,stamp(r.start,true)+' --> '+stamp(r.end,true),
    (r.side==='L'?'[左] ':'[右] ')+(r.moment?'[反应] ':'')+r.text].join('\r\n')).join('\r\n\r\n')+'\r\n';
}
function ticks(time){
  const m=time.match(/^(\d{1,2}):([0-5]\d):([0-5]\d)[,.](\d{3})$/);
  if(!m)return -1;
  return (Number(m[1])*3600+Number(m[2])*60+Number(m[3]))*1000+Number(m[4]);
}
export function parseSrt(input,duration){
  const blocks=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim().split(/\n[ \t]*\n+/);
  if(blocks.length>600)throw Error('请截取 600 句以内的片段。');
  let lastEnd=0;
  const acc=blocks.map((block,i)=>{
    const err=msg=>{throw Error('第 '+(i+1)+' 条字幕'+msg)};
    const lines=block.trim().split('\n');
    if(/^\d+$/.test(lines[0].trim()))lines.shift();
    const time=lines.shift()?.split(/\s*-->\s*/);
    const start=ticks(time[0].trim()),end=ticks(time[1]?.trim()||'');
    if(time.length!==2||start<0||end<=start)err('的时间看不懂。请导出 UTF-8 的 SRT 文件。');
    if(start<lastEnd)err('和前一条重叠了。请让每个时刻只有一个人说话。');
    if(end>duration+150||start>=duration)err('超出了视频时长。');
    const sentence=lines.join(' ').trim(), mark=sentence.match(/^(?:\[(左|右|L|R)\]|【(左|右)】|(左|右|L|R)\s*[:：])\s*/i);
    if(!mark)err('前面需要加 [左] 或 [右]。');
    const side=/左|L/i.test(mark[1]||mark[2]||mark[3])?'L':'R';
    let text=sentence.slice(mark[0].length);
    const moment=/^(?:\[反应\]|【反应】)/.test(text);
    if(moment)text=text.slice(4).trim();
    if(!text||Array.from(text).length>300)err('请写 1 到 300 字。');
    lastEnd=Math.min(end,duration);
    return {start,end:lastEnd,side,text,moment};
  });
  return acc;
}
const abort=()=>new DOMException('已取消','AbortError');
function ready(video,event,ms=15000){
  return new Promise((resolve,reject)=>{
    const finish=ok=>{
      clearTimeout(timer);
      video.removeEventListener(event,yes);
      video.removeEventListener('error',no);
      if(ok)resolve();
      else reject(Error('读不到这一帧。请使用浏览器能播放的 MP4 或 WebM。'));
    };
    const yes=()=>finish(true),no=()=>finish(false);
    const timer=setTimeout(no,ms);
    video.addEventListener(event,yes);
    video.addEventListener('error',no);
  });
}
export async function moveTo(video,time) {
  if(video.readyState<1)await ready(video,'loadedmetadata');
  if(time===0&&video.readyState<2&&video.currentTime===0)await ready(video,'loadeddata');
  if(Math.abs(video.currentTime-time/1000)<.0005&&video.readyState>=2&&!video.seeking)return;
  const wait=ready(video,'seeked');
  video.currentTime=Math.min(video.duration-.001,Math.max(0,time/1000));
  await wait;
}
export async function openMedia(file,srt) {
  if(!file||!srt)throw Error('视频和字幕都选好以后才能开始。');
  if(file.size>268435456||srt.size>1200000)throw Error('请截取 256 MB 以内的视频和 1 MB 以内的字幕。');
  const url=URL.createObjectURL(file);
  const video=$('video');
  video.playsInline=true;video.preload='auto';
  let wait=ready(video,'loadeddata');
  video.src=url;
  const release=()=>{video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url)};
  try{
    await wait;
    const duration=Math.round(video.duration*1000);
    if(!(duration>=200&&duration<=600000&&video.videoWidth>video.videoHeight)){
      throw Error('请选 10 分钟以内的横屏视频，两人分别坐在左右半边。');
    }
    const lines=parseSrt(await srt.text(),duration);
    const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',x)),u=>u.toString(16).padStart(2,'0')).join('');
    // Identifies the same video and labelled subtitles if the user reopens them.
    // Video bytes never enter an HTTP request.
    const buffer=await file.arrayBuffer();
    const id='local-'+(await digest(new TextEncoder().encode(await digest(buffer)+JSON.stringify(lines)))).slice(0,32);
    let tracks=null;
    try{
      const found=readTracks(buffer,duration);
      if(found.video.w===video.videoWidth&&found.video.h===video.videoHeight&&await canConform(found))tracks=found;
    }catch{/* The native recorder can still use other browser-playable sources. */}
    const framing={L:{w:.50,x:0,y:.40},R:{w:.50,x:0,y:.40}};
    return {id,video,url,release,lines,duration,framing,file,tracks,title:file.name.replace(/\.[^./]+$/,'').slice(0,26)||'自带短片',
            location:'本机视频',cast:['左边','右边']};
  }catch(e){release();throw e}
}

export function canvas(w=1280,h=720){
  const cn=$('canvas');cn.width=w;cn.height=h;return cn;
}
export function sourceOf(story,ms,base) {
  if(story.video)return story.video;
  stage(base.getContext('2d'),story,ms);
  return base;
}
export function render(ctx,source,shot,story,ms,withText=true){
  frame(ctx,source,shot,story.framing);
  if(withText)writeLine(ctx,story,ms);
}
export function download(data,file,mime='application/json') {
  const link=$('a'),blob=data instanceof Blob?data:new Blob([data],{type:mime});
  const url=URL.createObjectURL(blob);
  link.href=url;link.download=file;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}


export async function saveMovie(story,shots,{captions=true,realtime=false,progress,signal,pictures=null}) {
  const base=canvas(1600,900), output=canvas(), ctx=output.getContext('2d',{alpha:false});
  function draw(ms,v){
    const shot=pictures?pictures[atLine(pictures,ms)].shot:shots[atLine(story.lines,ms)];
    const src=v||sourceOf(story,ms,base);
    render(ctx,src,shot,story,ms,captions);
  }
  if(story.tracks&&!realtime)return await conform(story,output,draw,progress,signal);
  if(!story.video&&!realtime&&await canEncode()){
    return await encode(story.duration,output,draw,progress,signal);
  }
  if(!globalThis.MediaRecorder||!output.captureStream)throw Error('这个浏览器不能录制视频。请用新版 Edge 或 Chrome。');
  const hasAudio=!!story.video;
  const types=hasAudio?['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/webm;codecs=vp9,opus','video/webm']:
    ['video/mp4;codecs=avc1.42E01F','video/webm;codecs=vp9','video/webm'];
  const mimeType=types.find(t=>MediaRecorder.isTypeSupported(t));
  if(!mimeType)throw Error('当前设备没有可用的编码器。可以先保存剪辑清单。');
  const stream=output.captureStream(30);
  let v,ac,recorder,raf,timer,end,fail,src,sink;
  const blocks=[];
  try{
    if(hasAudio){
      ac=new AudioContext();
      await ac.resume();
      v=$('video');v.playsInline=true;
      const loading=ready(v,'loadeddata');
      v.src=story.url;v.preload='auto';
      await loading;
      src=ac.createMediaElementSource(v);sink=ac.createMediaStreamDestination();
      src.connect(sink);
      stream.addTrack(sink.stream.getAudioTracks()[0]);
    }
    if(signal.aborted)throw abort();
    draw(0,v);
    recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:5300000,audioBitsPerSecond:160000});
    const done=new Promise((resolve,reject)=>{end=resolve;fail=reject});
    const stop=()=>{
      if(recorder.state!=='inactive')recorder.stop();
    };
    const cancel=()=>fail(abort());
    const visibility=()=>{if(document.hidden)fail(Error('录制时请停留在当前页面。回到这里后可重试。'))};
    recorder.ondataavailable=e=>{if(e.data.size)blocks.push(e.data)};
    recorder.onstop=end;
    recorder.onerror=()=>fail(Error('浏览器中途停止了录制。请重试或换用 Edge。'));
    if(v){v.onended=stop;v.onerror=()=>fail(Error('原片播放中断了。'))}
    signal.addEventListener('abort',cancel);
    document.addEventListener('visibilitychange',visibility);
    try{
      recorder.start();
      const start=performance.now();
      if(v)v.play().catch(e=>fail(e));
      function tick(){
        if(signal.aborted||recorder.state==='inactive')return;
        const t=v?v.currentTime*1000:performance.now()-start;
        if(t>=story.duration){stop();return}
        if(!v||v.readyState>=2)draw(t,v);
        progress(t/story.duration);
        raf=requestAnimationFrame(tick);
      }
      tick();timer=setTimeout(()=>fail(Error('导出超时，请换一段更短的视频。')),story.duration*1.35+20000);
      await done;
    }finally{
      clearTimeout(timer);cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange',visibility);
      signal.removeEventListener('abort',cancel);
    }
    if(!blocks.length)throw Error('没有录到有效画面。');
    progress(1);
    return new Blob(blocks,{type:mimeType.split(';')[0]});
  }finally{
    if(recorder&&recorder.state!=='inactive')recorder.stop();
    if(v){v.pause();v.onended=null;v.onerror=null;v.removeAttribute('src');v.load()}
    if(src)src.disconnect();
    if(ac)await ac.close();
    stream.getTracks().forEach(track=>track.stop());
  }
}

