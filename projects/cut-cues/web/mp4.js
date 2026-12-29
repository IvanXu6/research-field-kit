/* Small 720p MP4 writer. One chunk per track, monotone AVC timestamps,
   optional AAC sample pass-through from a source indexed by source.js. */
const u8=(...v)=>new Uint8Array(v),u16=n=>u8(n>>8,n),u32=n=>u8(n>>>24,n>>>16,n>>>8,n);
const bytes=v=>new TextEncoder().encode(v),zero=n=>new Uint8Array(n);
function cat(...parts){
  const out=new Uint8Array(parts.reduce((n,p)=>n+p.byteLength,0));
  let off=0;
  for(const part of parts){out.set(part,off);off+=part.byteLength}
  return out;
}
const box=(name,...payload)=>cat(u32(8+payload.reduce((n,p)=>n+p.byteLength,0)),bytes(name),...payload);
const full=(name,flags,...payload)=>box(name,u32(flags),...payload);
const ns=parts=>{
  const bytes=zero(4*parts.length),view=new DataView(bytes.buffer);
  for(let i=0;i<parts.length;i++)view.setUint32(i*4,parts[i]);
  return bytes;
};
function timeTable(durations){
  const runs=[];
  for(const n of durations){
    if(runs.length&&runs[runs.length-1]===n)runs[runs.length-2]++;
    else runs.push(1,n);
  }
  return full('stts',0,ns([runs.length/2,...runs]));
}
const identity=ns([65536,0,0,0,65536,0,0,0,0x40000000]);
function pack(width,height,rate,samples,description,deltas=null,audio=null){
  const len=samples.length,duration=deltas?deltas.reduce((s,t)=>s+t,0):len;
  const vSize=samples.reduce((n,s)=>n+s.data.byteLength,0);
  const aSize=audio?audio.frames.reduce((n,s)=>n+s.size,0):0;
  const ftyp=box('ftyp',bytes('isom'),u32(512),bytes('isomiso2avc1mp41'));
  const avc1=box('avc1',zero(6),u16(1),zero(16),u16(width),u16(height),u32(72<<16),u32(72<<16),
    u32(0),u16(1),zero(32),u16(24),u16(65535),box('avcC',description));
  const stsd=full('stsd',0,u32(1),avc1);
  const stts=deltas?timeTable(deltas):full('stts',0,ns([1,len,1]));
  const stsc=full('stsc',0,ns([1,1,len,1]));
  const stsz=full('stsz',0,ns([0,len,...samples.map(s=>s.data.byteLength)]));
  const keys=samples.flatMap((s,i)=>s.key?[i+1]:[]);
  const stss=full('stss',0,ns([keys.length,...keys]));
  const mvhd=full('mvhd',0,ns([0,0,rate,duration,65536]),u16(256),zero(10),identity,zero(24),u32(audio?3:2));
  const tkhd=full('tkhd',7,ns([0,0,1,0,duration]),zero(16),identity,ns([width<<16,height<<16]));
  const mdhd=full('mdhd',0,ns([0,0,rate,duration]),u16(0x55c4),u16(0));
  const hdlr=full('hdlr',0,zero(4),bytes('vide'),zero(12),bytes('Bieqie\0'));
  const vmhd=full('vmhd',1,zero(8));
  const dinf=box('dinf',full('dref',0,u32(1),full('url ',1)));
  function sound(offset){
    const count=audio.frames.length, trackLength=Math.min(duration,Math.round(audio.seconds*rate));
    const entry=box('mp4a',audio.header,audio.esds);
    const sample=box('stbl',full('stsd',0,u32(1),entry),timeTable(audio.frames.map(f=>f.duration)),
      full('stsc',0,ns([1,1,count,1])),full('stsz',0,ns([0,count,...audio.frames.map(f=>f.size)])),
      full('stco',0,ns([1,offset])));
    const ath=full('tkhd',7,ns([0,0,2,0,trackLength]),zero(12),u16(256),zero(2),identity,zero(8));
    const edit=box('edts',full('elst',0,ns([1,trackLength,audio.trim,65536])));
    const amh=full('mdhd',0,ns([0,0,audio.clock,audio.total]),u16(0x55c4),u16(0));
    const handler=full('hdlr',0,zero(4),bytes('soun'),zero(12),bytes('Sound\0'));
    const info=box('minf',full('smhd',0,zero(4)),dinf,sample);
    return box('trak',ath,edit,box('mdia',amh,handler,info));
  }
  function movie(offset){
    const stco=full('stco',0,ns([1,offset]));
    const stbl=box('stbl',stsd,stts,stss,stsc,stsz,stco);
    const vtrack=box('trak',tkhd,box('mdia',mdhd,hdlr,box('minf',vmhd,dinf,stbl)));
    return box('moov',mvhd,vtrack,audio?sound(offset+vSize):zero(0));
  }
  const moov=movie(ftyp.length+movie(0).length+8);
  const head=cat(u32(8+vSize+aSize),bytes('mdat'));
  const payload=[ftyp,moov,head,...samples.map(s=>s.data)];
  if(audio)for(const frame of audio.frames)payload.push(frame.data);
  return new Blob(payload,{type:'video/mp4'});
}

const RATE=24;
const cfg={
  codec:'avc1.42001f',width:1280,height:720,bitrate:5300000,framerate:RATE,
  hardwareAcceleration:'prefer-software',latencyMode:'realtime',avc:{format:'avc'}
};
export async function canEncode(){
  if(!globalThis.VideoEncoder||!globalThis.VideoFrame)return false;
  try{return (await VideoEncoder.isConfigSupported(cfg)).supported}catch{return false}
}
export async function encode(duration,canvas,draw,progress,signal){
  const frames=Math.ceil(duration*RATE/1000),samples=[];
  let error,desc;
  const encoder=new VideoEncoder({
    output(chunk,info){
      if(info.decoderConfig?.description)desc=new Uint8Array(info.decoderConfig.description);
      const data=new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({data,key:chunk.type==='key',timestamp:chunk.timestamp});
    },
    error:e=>error=e,
  });
  const turn=()=>new Promise(resolve=>setTimeout(resolve,1));
  try{
    encoder.configure(cfg);
    for(let i=0;i<frames;i++){
      if(error)throw error;
      if(signal.aborted)throw new DOMException('已取消','AbortError');
      draw(1000*i/RATE);
      const f=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/RATE),duration:Math.round(1e6/RATE)});
      try{encoder.encode(f,{keyFrame:i%48===0})}finally{f.close()}
      if(i%4===0){progress(i/frames);await turn()}
      while(encoder.encodeQueueSize>6&&!error&&!signal.aborted)await turn();
    }
    await encoder.flush();
    if(error)throw error;
    if(signal.aborted)throw new DOMException('已取消','AbortError');
    if(samples.length!==frames||!desc||samples.some((s,i)=>i&&s.timestamp<=samples[i-1].timestamp)){
      throw Error('这台设备不能按帧导出。请使用实时录制。');
    }
    progress(1);
    return pack(canvas.width,canvas.height,RATE,samples,desc);
  }finally{if(encoder.state!=='closed')encoder.close()}
}


function forVideo({video}){
  const fps=video.frames.length/video.seconds;
  return {...cfg,framerate:Math.max(1,fps),codec:fps>30.01?'avc1.420020':cfg.codec};
}
export async function canConform(tracks){
  if(!globalThis.VideoDecoder||!globalThis.VideoEncoder||!globalThis.VideoFrame)return false;
  try{
    const a=await VideoDecoder.isConfigSupported(tracks.video.config);
    const b=await VideoEncoder.isConfigSupported(forVideo(tracks));
    return a.supported&&b.supported;
  }catch{return false}
}
export async function conform(story,canvas,draw,progress,signal){
  const {video,audio}=story.tracks;
  const buffer=await story.file.arrayBuffer(),samples=[];
  const bytesOf=f=>new Uint8Array(buffer,f.pos,f.size);
  const fail=()=>Error('无法逐帧剪这段素材，请勾选实时录制再试。');
  const total=video.frames.length;
  let error=null,desc=null,decoded=0,last=-1,limit=performance.now()+20000;
  const encoder=new VideoEncoder({
    output(chunk,meta){
      if(meta.decoderConfig?.description)desc=new Uint8Array(meta.decoderConfig.description);
      const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);
      samples.push({data,key:chunk.type==='key',timestamp:chunk.timestamp});
    },
    error:e=>error=e
  });
  const decoder=new VideoDecoder({
    output(frame){
      try{
        if(error||signal.aborted)return;
        const t=frame.timestamp;
        if(t<=last||t<0){error=fail();return}
        last=t;limit=performance.now()+20000;
        draw(t/1000,frame);
        const output=new VideoFrame(canvas,{timestamp:t,duration:video.deltas[decoded]});
        try{encoder.encode(output,{keyFrame:decoded%48===0})}finally{output.close()}
        if(++decoded%4===0)progress(.96*decoded/total);
      }catch(e){error=e}
      finally{frame.close()}
    },
    error:e=>error=e
  });
  function check(){
    if(signal.aborted)throw new DOMException('已取消','AbortError');
    if(error||performance.now()>limit)throw fail();
  }
  try{
    encoder.configure(forVideo(story.tracks));
    decoder.configure(video.config);
    for(let i=0;i<total;i++){
      check();
      // Restrict in-flight data. Decoders may retain multiple reordered frames.
      while(i-decoded>26||decoder.decodeQueueSize>9||encoder.encodeQueueSize>6){
        await new Promise(resolve=>setTimeout(resolve,2));check();
      }
      const f=video.frames[i];
      decoder.decode(new EncodedVideoChunk({type:f.key?'key':'delta',timestamp:f.time,data:bytesOf(f)}));
    }
    await decoder.flush();check();
    await encoder.flush();check();
    if(decoded!==total||samples.length!==total||!desc)throw fail();
    let expected=0;
    for(let i=0;i<total;i++){
      if(samples[i].timestamp!==expected)throw fail();
      expected+=video.deltas[i];
    }
    const sound=audio?{...audio,frames:audio.frames.map(f=>({size:f.size,duration:f.duration,data:bytesOf(f)}))}:null;
    const result=pack(canvas.width,canvas.height,1000000,samples,desc,video.deltas,sound);
    progress(1);return result;
  }catch(e){
    if(e.name==='AbortError')throw e;
    throw fail();
  }finally{
    if(decoder.state!=='closed')decoder.close();
    if(encoder.state!=='closed')encoder.close();
  }
}

