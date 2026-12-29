// Each half is measured independently. No face images or face identity descriptors
// are kept. During the scan we retain motion, scale and pose only.
import {FaceLandmarker,FilesetResolver} from './lib/vision_bundle.mjs';
import {readTracks} from './source.mjs';
export const STEP=125;
const root=new URL('./lib/',import.meta.url).href;
const deg=180/Math.PI,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export async function newReader(){
  const files=await FilesetResolver.forVisionTasks(root+'wasm');
  return FaceLandmarker.createFromOptions(files,{
    baseOptions:{modelAssetPath:root+'face_landmarker.task',delegate:'CPU'},
    runningMode:'IMAGE',numFaces:1,minFaceDetectionConfidence:.43,minFacePresenceConfidence:.45,
    outputFaceBlendshapes:false,outputFacialTransformationMatrixes:true
  });
}

export function project(result,ratio){
  const pts=result.faceLandmarks[0], mat=result.facialTransformationMatrixes[0]?.data;
  if(!pts||!mat)return null;
  // All 2D distances are expressed as fractions of the picture height.
  const p=i=>({x:pts[i].x*ratio,y:pts[i].y});
  const top=p(10),jaw=p(152),nose=p(1),a=p(33),b=p(263),h=dist(top,jaw);
  const cx=(top.x+jaw.x)/2,cy=(top.y+jaw.y)/2;
  if(h<.092||h>1.35||cx<0||cx>ratio||cy<0||cy>1)return null;
  const mid=(a.y+b.y)*.5;
  const yaw=Math.atan2(mat[8],mat[10])*deg;
  const pitch=Math.atan2(-mat[9],Math.hypot(mat[8],mat[10]))*deg;
  const roll=Math.atan2(mat[1],mat[5])*deg;
  const f={x:nose.x,y:nose.y,h,cx:cx/ratio,cy,pitch,yaw,roll,
    rel:(nose.y-mid)/h,eye:mid,mouth:dist(p(13),p(14))/h};
  for(const key in f){
    if(!Number.isFinite(f[key]))return null;
    f[key]=Math.round(f[key]*100000)/100000;
  }
  return f;
}

export function sampler(reader,sourceWidth,sourceHeight,debug){
  const ratio=sourceWidth/2/sourceHeight, scale=Math.min(1,368/Math.max(sourceWidth/2,sourceHeight));
  const w=Math.round(sourceWidth/2*scale),h=Math.round(sourceHeight*scale);
  const canvas=new OffscreenCanvas(w,h);
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  return function sample(frame,t){
    const row={t};
    for(const [i,id] of ['L','R'].entries()){
      ctx.drawImage(frame,i*sourceWidth/2,0,sourceWidth/2,sourceHeight,0,0,w,h);
      row[id]=project(reader.detect(canvas),ratio);
      if(debug)debug(canvas,id,t,row);
    }
    return row;
  };
}

// Decode in presentation order, inspecting the first frame on or after each
// 125-ms boundary. Decoder queues are deliberately small even on 4k video.
export async function scanIndexed(file,duration,reader,onProgress,debug,range){
  const buffer=await file.arrayBuffer();
  let video;
  try{
    video=readTracks(buffer,duration).video;
    if(!(await VideoDecoder.isConfigSupported(video.config)).supported)throw Error();
  }catch{throw Error('usePlayer')}
  const from=range?.[0]??0,to=range?.[1]??duration;
  const measure=sampler(reader,video.w,video.h,debug),rows=[];
  let next=from,error,decoded=0,seen=0;
  let until=performance.now()+24000;
  const decoder=new VideoDecoder({
    error:()=>{error=Error('usePlayer')},
    output(frame){
      try{
        if(error)return;
        const ms=Math.round(frame.timestamp/1000);
        if(ms>=next&&ms<to){
          const row=measure(frame,ms);
          rows.push(row);
          next=from+(Math.floor((ms-from)/STEP)+1)*STEP;
          if(rows.length===1||rows.length%5===0)onProgress(ms,rows.length);
        }
        until=performance.now()+24000;
        decoded++;
      }catch(e){error=e}
      finally{frame.close()}
    }
  });
  try{
    decoder.configure(video.config);
    let start=0;
    if(from>0)video.frames.forEach((f,i)=>{if(f.key&&f.time<=from*1000)start=i});
    for(let i=start;i<video.frames.length;i++){
      if(error)throw error;
      const f=video.frames[i];
      if(f.time>=to*1000&&f.key)break;
      while(seen-decoded>=28||decoder.decodeQueueSize>=10){
        if(error)throw error;
        if(performance.now()>until)throw Error('usePlayer');
        await new Promise(r=>setTimeout(r,2));
      }
      decoder.decode(new EncodedVideoChunk({type:f.key?'key':'delta',timestamp:f.time,
        data:new Uint8Array(buffer,f.pos,f.size)}));
      seen++;
    }
    await decoder.flush();
    if(error)throw error;
    if(rows.length<2)throw Error('usePlayer');
    return rows;
  }finally{
    if(decoder.state!=='closed')decoder.close();
  }
}

