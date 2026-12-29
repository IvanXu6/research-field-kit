/* Procedural material boards, created for this project. No external image files.
   The matcher receives only the pixel readouts, never a permutation or a sample name. */
(function(g){
'use strict';
const catalog={
  cloth:['织物样本板','换位','flat','按行从左到右读。点编号核对两张图中同一格的布样。','第 3 格的橙色样片和第 10 格的蓝色样片换了位置。','#d86c3b','#165d9c'],
  still:['换灯后的样本板','只换光','flat','这次整体偏暖，先检查两张照片的方向。','这块板没有换位。光线让每块布都变了颜色。','#ceb462','#726d37'],
  twice:['颜料色票','两对','flat','留意一处换位是否足以解释整盘变化。','第 1 和 9 格互换，第 4 和 11 格也互换。要核对两对。','#458b85','#b14939'],
  tags:['几乎一样的灰','翻背签','flat','共有三块深灰。用纯色模式，试试只翻一张背签。','第 2 和 10 格调换。10 号背面写着原位 2。允许每个通道偏 12，照片也支持 6 和 10 互换。','#444744','#232523'],
  twin:['两片相同的釉色','同色盲区','flat','两片釉色完全相同，先看照片能不能区分。','有意调换了 3 和 10。图案和颜色都相同，必须靠背签或其他线索。','#cca241','#cca241']
};
const W=840,H=754;
const palette=[[25,124,122],[225,176,76],[211,83,40],[85,116,44],
  [115,150,170],[134,53,56],[191,174,145],[193,98,127],
  [223,216,184],[41,82,157],[46,54,64],[101,71,116]];
const kinds=Object.keys(catalog);
const map=[[.149,.226],[.851,.226],[.851,.774],[.149,.774]];
const oblique=[[.179,.209],[.843,.258],[.865,.78],[.133,.753]];
function invert(q) {
  const [[x,y],[x1,y1],[x2,y2],[x3,y3]]=q;
  const dx=x1-x2,dy=y1-y2,bx=x3-x2,by=y3-y2;
  const sx=x-x1+x2-x3,sy=y-y1+y2-y3;
  const d=dx*by-dy*bx,g=(sx*by-sy*bx)/d,h=(dx*sy-dy*sx)/d;
  const a=x1*(1+g)-x,b=x3*(1+h)-x,c=y1*(1+g)-y,e=y3*(1+h)-y;
  return (u,v,z)=>{
    const A=a-u*g,B=b-u*h,C=c-v*g,E=e-v*h;
    const D=A*E-B*C;
    z[0]=((u-x)*E-(v-y)*B)*3/D+.5;
    z[1]=(A*(v-y)-C*(u-x))*2/D+.5;
  };
}
function design(id,side) {
  if(!kinds.includes(id))throw Error('未知的合成场景');
  const items=palette.map(c=>c.slice());
  if(id==='twin')items[9]=items[2].slice();
  if(id==='tags'){
    items[1]=[30,30,31];items[5]=[31,32,31];items[9]=[65,65,66];
    for(let j=0;j<12;j++)if(![1,5,9].includes(j))items[j]=items[j].map(v=>86+Math.round(v*.65));
    if(side){items[1]=[51,51,52];items[5]=[29,32,31];items[9]=[23,23,24]}
  }
  if(side&&['cloth','twin'].includes(id))[items[2],items[9]]=[items[9],items[2]];
  if(side&&id==='twice')for(const [i,j] of [[0,8],[3,10]])[items[i],items[j]]=[items[j],items[i]];
  return items;
}
const limit=v=>Math.max(0,Math.min(255,Math.round(v)));
function synth(id,side) {
  const coords=side?oblique:map, project=invert(coords);
  const colors=design(id,side),data=new Uint8ClampedArray(W*H*4);
  const textile=['cloth','still'].includes(id),plain=['tags','twin'].includes(id);
  let seed=7711;
  const z=[0,0];
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296-.5}
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const t=(y*W+x)*4;
    project((x+.5)/W,(y+.5)/H,z);
    const u=z[0],v=z[1],col=Math.floor(u),row=Math.floor(v),i=row*4+col;
    const dx=u-col-.5,dy=v-row-.5,xx=Math.abs(dx),yy=Math.abs(dy);
    const a=random(),b=random();
    let r=235,g=228,bl=211,shade=4*a-6*x/W-8*y/H;
    const edge=Math.min(u+.022,v+.022,4.022-u,3.022-v);
    if(edge<0){
      const grain=3*Math.sin(15*u+.7*Math.sin(v*2))+3*Math.sin(284*u+2*v+2*Math.sin(6*v));
      shade+=grain+6*a-25*Math.max(0,1+edge*28);
      r=151;g=124;bl=95;
    }else if(u>0&&v>0&&u<4&&v<3){
      const rough=textile?.012*Math.abs((Math.floor((xx>yy?dy:dx)*42)%2)):0;
      const border=Math.max(xx,yy);
      if(border<.46-rough+a*.003){
        const base=colors[i]; r=base[0];g=base[1];bl=base[2];
        shade=0;
        if(!plain){
          const xw=(u*164)|0,yw=(v*159)|0;
          if(textile){
            const weave=(xw%4<2)!==(yw%4<2);
            shade+=(weave?4:-5)+11*a+3*b+Math.sin(89*u+3*v)*1.6;
            if((xx>.419||yy>.419)&&border<.427&&Math.floor((xx>yy?dy:dx)*39)%2===0) shade+=44;
          }else shade+=3*a+Math.sin(85*u)*1.2;
          shade+=4-9*dx-6*dy;
          if(side){
            const k=id==='still'?1.36:1;
            r=r*(1+.043*k)+5*k;g=g*(1-.019*k)+1.5*k;bl=bl*(1-.11*k)-2*k;
          }
        }
      }else{
        const d=Math.max(Math.abs(dx-.008),Math.abs(dy-.014))-.459;
        if(d<.035)shade-=clampShadow(d);
      }
    }
    data[t]=limit(r+shade);data[t+1]=limit(g+shade);data[t+2]=limit(bl+shade);data[t+3]=255;
  }
  return {width:W,height:H,data};
}
function clampShadow(d){return Math.max(0,Math.min(63,(.035-d)*1300))}
function layout(){
  return {type:'grid',rows:3,cols:4,reference:{corners:map.map(p=>p.slice())},target:{corners:oblique.map(p=>p.slice())}};
}
const api={synth,layout,catalog,kinds};
g.PairSamples=api;
if(typeof module!=='undefined')module.exports=api;
})(globalThis);
