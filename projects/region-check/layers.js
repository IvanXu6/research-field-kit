/* Read 8-bit, non-interlaced grayscale PNG as integer labels. Ignore rendering profiles.
   No palette conversion, lossy image decoding or automatic thresholding. */
'use strict';
const Layers=(()=>{
 const table=new Uint32Array(256);
 for(let i=0;i<256;i++){
   let x=i;for(let j=0;j<8;j++)x=(x&1)?0xedb88320^(x>>>1):x>>>1;
   table[i]=x;
 }
 function crc(data){
   let x=0xffffffff;
   for(const b of data)x=(x>>>8)^table[(x^b)&255];
   return (x^0xffffffff)>>>0;
 }
 function paeth(a,b,c){
   const p=a+b-c,x=Math.abs(p-a),y=Math.abs(p-b),z=Math.abs(p-c);
   return x<=y&&x<=z?a:y<=z?b:c;
 }
 async function read(file){
   if(!file||file.size>33554432)throw Error('请选择 32 MB 以内的灰度 PNG。');
   const buf=await file.arrayBuffer(),raw=new Uint8Array(buf),v=new DataView(buf);
   if(buf.byteLength<45||v.getUint32(0)!==0x89504e47||v.getUint32(4)!==0x0d0a1a0a)throw Error('标记文件须为 PNG。');
   let w=0,h=0,end=false,parts=[],hasData=false,closed=false;
   for(let i=8;i+12<=raw.length;){
     const len=v.getUint32(i),type=String.fromCharCode(...raw.subarray(i+4,i+8)),j=i+8+len;
     if(j+4>raw.length||crc(raw.subarray(i+4,j))!==v.getUint32(j))throw Error('标记文件不完整，请检查原件。');
     if(!/^[A-Za-z]{2}[A-Z][A-Za-z]$/.test(type))throw Error('PNG 块类型无效。');
     if(hasData&&type!=='IDAT')closed=true;
     if(closed&&type==='IDAT')throw Error('PNG 图像数据须连续。');
     if(type==='IHDR'){
       if(i!==8||len!==13||raw[i+16]!==8||raw[i+17]!==0||raw[i+18]||raw[i+19]||raw[i+20])
          throw Error('请导出 8 位单通道灰度 PNG，关闭交错。彩色预览和调色板图不能读取为编号。');
       w=v.getUint32(i+8);h=v.getUint32(i+12);
       if(!w||!h||w*h>16777216||Math.max(w,h)>8192)throw Error('标记尺寸应在 1600 万像素以内，长边至多 8192。');
     }else if(!w)throw Error('缺少 PNG 文件头。');
     else if(type==='IDAT'){hasData=true;parts.push(raw.subarray(i+8,j))}
     else if(type==='IEND'){end=(len===0&&j+4===raw.length);break}
     else if(['acTL','tRNS','fcTL','fdAT','eXIf'].includes(type)||type[0]===type[0].toUpperCase())throw Error('请使用无透明通道的静态灰度标记图。');
     i=j+4;
   }
   if(!end||!hasData)throw Error('PNG 文件缺少数据。');
   if(!globalThis.DecompressionStream)throw Error('请在新版 Edge 或 Chrome 打开。');
   const dst=new Uint8Array((w+1)*h);
   let n=0;
   try{
     const reader=new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
     while(true){
       const {value,done}=await reader.read();if(done)break;
       if(n+value.length>dst.length){await reader.cancel();throw Error('length')}
       dst.set(value,n);n+=value.length;
     }
   }catch{throw Error('标记解压失败，请用原始 PNG。')}
   if(n!==dst.length)throw Error('灰度数据与图片尺寸不符。');
   const px=new Uint8Array(w*h);
   for(let y=0,i=0,k=0;y<h;y++){
     const kind=dst[i++];if(kind>4)throw Error('PNG 行格式无法识别。');
     for(let x=0;x<w;x++,i++,k++){
       const a=x?px[k-1]:0,b=y?px[k-w]:0,c=x&&y?px[k-w-1]:0;
       const z=kind===0?0:kind===1?a:kind===2?b:kind===3?Math.floor((a+b)/2):paeth(a,b,c);
       px[k]=dst[i]+z;
     }
   }
   return {w,h,px};
 }
 function compare(old,now,extra){
   for(const img of [old,now]){
     if(!Number.isSafeInteger(img?.w)||!Number.isSafeInteger(img.h)||img.w<1||img.h<1||Math.max(img.w,img.h)>8192||img.w*img.h>16777216||
       !(img.px instanceof Uint8Array)||img.w*img.h!==img.px.length)throw Error('无效像素数据。');
   }
   if(extra!=null&&(!Number.isInteger(extra)||extra<1||extra>255))throw Error('编号必须为 1 至 255 的整数。');
   if(old.w!==now.w||old.h!==now.h)throw Error('两层尺寸不一致，请选同一张原图导出的标记。');
   const counts=new Uint32Array(256),hits=new Uint32Array(256),kinds=new Set();
   let area=0;
   for(let i=0;i<old.px.length;i++){
     const a=old.px[i],b=now.px[i];
     if(a){kinds.add(a);area++}
     if(b){counts[b]++;if(a)hits[b]++}
   }
   if(kinds.size>1)throw Error('旧图包含多个非零编号。请先选定一处，导出二值标记。');
   const stats=[{id:0,count:counts.reduce((s,x)=>s+x,0),hit:hits.reduce((s,x)=>s+x,0)}];
   for(let id=1;id<256;id++)if(counts[id]||id===extra)stats.push({id,count:counts[id],hit:hits[id]});
   for(const entry of stats){
     const {count,hit}=entry,union=area+count-hit;
     Object.assign(entry,{lost:area-hit,added:count-hit,coverage:area?hit/area:null,iou:union?hit/union:null});
   }
   return {area,stats};
 }
 function overlay(old,now,id,mode='both'){
   const {w,h}=old,im=new ImageData(w,h);
   const colors=[[0,0,0,0],[255,132,47,160],[61,175,255,168],[57,244,183,184]];
   const inside=j=>(mode!=='new'&&old.px[j]?1:0)+(mode!=='old'&&(id?now.px[j]===id:now.px[j])?2:0);
   for(let i=0;i<w*h;i++){
     const k=inside(i);if(!k)continue;
     im.data.set(colors[k],i*4);
     if(i%w===0||i%w===w-1||i<w||i>=w*(h-1)||inside(i+1)!==k||inside(i-1)!==k||inside(i-w)!==k||inside(i+w)!==k)
       im.data[i*4+3]=255;
   }
   return im;
 }
 return {read,compare,overlay};
})();
if(typeof module==='object'&&module.exports) module.exports=Layers;
else globalThis.Layers=Layers;
