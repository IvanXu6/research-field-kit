'use strict';
// Deterministic integer fixtures for the recorder. No photo assets or EXIF.
const fs = require('node:fs'), path = require('node:path');
const {crc32, deflateSync} = require('node:zlib');
function number(n){const t=Buffer.alloc(4);t.writeUInt32BE(n);return t;}
function chunk(name,payload){
  const body=Buffer.concat([Buffer.from(name),payload]);
  return Buffer.concat([number(payload.length), body, number(crc32(body))]);
}
function png(w,h,fn,channels=1){
  const scan=Buffer.alloc(h*(1+w*channels));
  for(let y=0,i=0;y<h;y++){
    ++i;
    for(let x=0;x<w;x++){
      const v=fn(x,y);
      if(channels===1)scan[i++]=v;
      else for(const c of v)scan[i++]=c;
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([number(w),number(h),Buffer.from([8,channels===1?0:2,0,0,0])])),
    chunk('IDAT',deflateSync(scan)),chunk('IEND',Buffer.alloc(0))]);
}
function fixtures(){
  const size=432, pos=[108,324], boxes=pos.flatMap(y=>pos.map(x=>[x-62,y-62,x+62,y+62]));
  const palette=[[231,155,73],[38,176,157],[232,155,72],[101,133,219]];
  function board(x,y,ref=false){
    const idx=Number(x>=216)+Number(y>=216)*2;
    const i=x%216-108,j=y%216-108;
    const ax=Math.abs(i),ay=Math.abs(j),rad=Math.hypot(i,j);
    const shift=ref?[2,0,3,1][idx]:idx;
    const tone=ref?[0,3,1,2][idx]:idx;
    const rough=2*Math.sin(y*.32)+3*Math.cos(x*.17);
    let bg=32+rough+x/60-y/42;
    if(ax>100||ay>100)bg-=10;
    else if(ax===100||ay===100)bg+=22;
    else if(Math.hypot(ax-86,ay-86)<5)bg+=48;
    else if(x%27===0||y%27===0)bg+=6;
    let pix=[bg,bg+11,bg+25];
    const k=[Math.max(ax,ay),rad,Math.max(.866*ax+.5*ay,ay),.72*(ax+ay)][shift];
    if(k<=57&&rad>14){
      const lit=(k<54?1:1.1)-(i+j)*.0009+(rad<=17?-.29:0);
      pix=palette[tone].map(c=>Math.max(1,Math.min(255,Math.round(c*lit+rough))));
    }
    return pix;
  }
  const mark=(x,y)=>x>=36&&x<180&&y>=58&&y<158;
  const fresh=(x,y)=>y>=58&&y<158?(x>=0&&x<144?6:x>=144&&x<180?5:0):x>=260&&x<388&&y>=260&&y<388?9:0;
  const files={'board.png':png(size,size,board,3),'reference.png':png(size,size,(x,y)=>board(x,y,true),3),
    'old.png':png(size,size,(x,y)=>mark(x,y)?255:0),'new.png':png(size,size,fresh)};
  const audit={a:14400,counts:{5:3600,6:14400,9:16384},overlap:{5:3600,6:10800,9:0}};
  const raw=Object.fromEntries(Object.entries(files).map(([n,b])=>[n,b.toString('base64')]));
  const photos={'board.png':{source:'board.png'},'reference.png':{source:'reference.png'}};
  const samples=[{name:'零件定位板',img:'board.png',boxes,which:0,prompts:[2,0,3,1].map((j,i)=>({img:'reference.png',rect:boxes[i],good:[j]}))}];
  const layers=[6,9].map((listed,i)=>({name:['一个框分成两处','编号指向别处'][i],img:'board.png',old:raw['old.png'],now:raw['new.png'],audit,listed,
    note:['旧框落在 5 号与 6 号两处。选「全部」看看漏了多少。','9 号的面积最大。点「原图」和「叠加」看看它在哪。'][i]}));
  return {files,script:'window.SAMPLES='+JSON.stringify({photos,samples,layers,raw})+';\n'};
}
if(require.main===module){
  const base=path.resolve(__dirname,'..'),{files,script}=fixtures();
  fs.mkdirSync(path.join(base,'examples'),{recursive:true});
  for(const [n,b] of Object.entries(files))fs.writeFileSync(path.join(base,'examples',n),b);
  fs.writeFileSync(path.join(base,'assets/cases.js'),script);
}
module.exports={fixtures,png,chunk};
