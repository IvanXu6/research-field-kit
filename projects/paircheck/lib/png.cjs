/* Bounded, non-interlaced 8-bit PNG reader for local jobs.
 * Browser work files use lossless canvas PNG. Other formats go through the web UI.
 */
'use strict';
const z=require('node:zlib');
const sig=Buffer.from([137,80,78,71,13,10,26,10]);
function check(ok,msg){if(!ok)throw Error('PNG · '+msg)}
function chunk(name,b){
  const out=Buffer.alloc(b.length+12);
  out.writeUInt32BE(b.length);out.write(name,4,4,'ascii');out.set(b,8);
  out.writeUInt32BE(z.crc32(out.subarray(4,-4)),out.length-4);
  return out;
}
function encode({width,height,data}){
  const header=Buffer.alloc(13);
  header.writeUInt32BE(width);header.writeUInt32BE(height,4);
  header[8]=8;header[9]=6;
  const stride=width*4,raw=Buffer.alloc((stride+1)*height);
  check(data.length===stride*height,'像素长度不符');
  for(let i=0;i<height;i++){
    const p=i*(stride+1);
    raw[p]=1;
    for(let j=0;j<stride;j++){
      const k=i*stride+j;
      raw[p+1+j]=data[k]-(j>=4?data[k-4]:0);
    }
  }
  return Buffer.concat([sig,chunk('IHDR',header),chunk('IDAT',z.deflateSync(raw,{level:6})),chunk('IEND',Buffer.alloc(0))]);
}
function paeth(a,b,c){
  const p=a+b-c,x=Math.abs(p-a),y=Math.abs(p-b),q=Math.abs(p-c);
  return x<=y&&x<=q?a:y<=q?b:c;
}
function decode(bytes){
  check(bytes.length<=42*1024*1024&&bytes.subarray(0,8).equals(sig),'仅支持 PNG。JPG、WebP 请用网页，或先用 scripts/to_png.py。');
  let width,height,channels,palette,color,p=8,done=false;
  const chunks=[];
  while(p+12<=bytes.length){
    const n=bytes.readUInt32BE(p),type=bytes.toString('ascii',p+4,p+8);
    check(p+n+12<=bytes.length,'文件截断');
    const b=bytes.subarray(p+8,p+8+n);
    check(z.crc32(bytes.subarray(p+4,p+8+n))===bytes.readUInt32BE(p+8+n),'校验失败 '+type);
    if(type==='IHDR'){
      check(p===8&&n===13,'图头损坏');
      width=b.readUInt32BE(0);height=b.readUInt32BE(4);color=b[9];
      channels=({0:1,2:3,3:1,4:2,6:4})[color];
      check(width>=36&&height>=36&&width<=4096&&height<=4096&&width*height<=9400000,
        '宽高至少 36，长边至多 4096 且总像素不超过 940 万。');
      check(channels&&b[8]===8&&!b[10]&&!b[11]&&!b[12],'请转换为非隔行的 8 位 RGB 图片。');
    }else if(type==='PLTE')palette=b;
    else if(type==='IDAT')chunks.push(b);
    else if(type==='IEND'){done=true;break}
    else if(['tRNS','acTL','eXIf'].includes(type))throw Error('请先去除透明、动画或方向元数据，或用浏览器选图。');
    p+=n+12;
  }
  check(done&&chunks.length&&channels,'文件缺少图像数据');
  const stride=width*channels,limit=(stride+1)*height;
  const packed=z.inflateSync(Buffer.concat(chunks),{maxOutputLength:limit});
  check(packed.length===limit,'解码长度不符');
  const data=Buffer.alloc(width*height*4),prior=Buffer.alloc(stride),cur=Buffer.alloc(stride);
  let o=0;
  for(let y=0;y<height;y++){
    const start=(stride+1)*y,filter=packed[start];
    check(filter<=4,'不支持的行滤波');
    for(let x=0;x<stride;x++){
      const a=x<channels?0:cur[x-channels],b=prior[x],c=x<channels?0:prior[x-channels];
      const f=filter===1?a:filter===2?b:filter===3?(a+b)>>1:filter===4?paeth(a,b,c):0;
      cur[x]=packed[start+x+1]+f;
    }
    for(let x=0;x<stride;x+=channels){
      let r,g,b;
      if(color===3){
        const s=cur[x]*3;
        check(palette&&palette.length>=s+3,'调色板有误');
        r=palette[s];g=palette[s+1];b=palette[s+2];
      }else{
        if([4,6].includes(color))check(cur[x+channels-1]===255,'含透明像素，请先铺白底。');
        r=cur[x];g=channels>=3?cur[x+1]:r;b=channels>=3?cur[x+2]:r;
      }
      data[o++]=r;data[o++]=g;data[o++]=b;data[o++]=255;
    }
    prior.set(cur);
  }
  return {width,height,data};
}
function loadPixels(image){
  const {width,height,data}=image;
  return {canvas:{width,height},read(x,y,w,h){
    const out=new Uint8Array(w*h*4);
    for(let k=0;k<h;k++){
      const start=((k+y)*width+x)*4;
      out.set(data.subarray(start,start+w*4),k*w*4);
    }
    return out;
  }};
}
function payload(image){
  const {width,height}=image;
  return {width,height,png:encode(image).toString('base64')};
}
module.exports={encode,decode,loadPixels,payload};
