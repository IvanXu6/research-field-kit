/* Original artwork. A small 1600 x 900 stage, in camera coordinates.
   All poses, weather, light and cuts are functions of time, so seeking and
   re-rendering a cut don't depend on a previous frame or playback history. */
import {atLine,nameOf} from './stories.js';
const TAU = Math.PI*2, {sin,cos,abs,min,max,pow} = Math;
const ink='#2e2330', chalk='#ffedc8';
const FONTS='"Microsoft YaHei","PingFang SC",sans-serif';
export const W=1600,H=900;
let c, paper, bg, setId;
function canvas(w=W,h=H){
  const cn=document.createElement('canvas');cn.width=w;cn.height=h;return cn;
}
const clamp=x=>Math.max(0,Math.min(1,x)), smooth=x=>clamp(x)*clamp(x)*(3-2*clamp(x));
function fade(from,to,t){return smooth((t-from)/(to-from))}
function rng(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
function g(y,h,...colors){
  const grad=c.createLinearGradient(0,y,0,h);
  colors.forEach((col,i)=>grad.addColorStop(i/(colors.length-1),col));
  return grad;
}
function fill(fill,stroke,width=4){
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
}
function r(x,y,w,h,color,radius=0,stroke,line){
  c.beginPath();c.roundRect(x,y,w,h,radius);fill(color,stroke,line);
}
function o(x,y,w,h,color,stroke,line,tilt=0){
  c.beginPath();c.ellipse(x,y,w,h,tilt,0,TAU);fill(color,stroke,line);
}
function path(d,color,stroke,line){
  const p=new Path2D(d);
  if(color){c.fillStyle=color;c.fill(p)}
  if(stroke){c.lineWidth=line||4;c.strokeStyle=stroke;c.stroke(p)}
  return p;
}
function s(d,color=ink,line=4){path(d,null,color,line)}
function l(x,y,x2,y2,stroke,width=3){
  c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);fill(null,stroke,width);
}
function glow(x,y,r,col){
  const grad=c.createRadialGradient(x,y,0,x,y,r);
  grad.addColorStop(0,col);grad.addColorStop(1,col.slice(0,7)+'00');
  o(x,y,r,r,grad);
}
function text(t,x,y,size,color,weight=700,align='center'){
  c.font=weight+' '+size+'px '+FONTS;c.textAlign=align;c.fillStyle=color;c.fillText(t,x,y);
}
function local(x,y,angle=0,sx=1,sy=sx){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(sx,sy);
}
function grain(){
  if(!paper){
    const p=canvas(326,326), ctx=p.getContext('2d'), r=rng(832), d=ctx.createImageData(p.width,p.height);
    for(let i=0;i<d.data.length;i+=4){
      const k=r()>.58?254:12;
      d.data[i]=k;d.data[i+1]=k;d.data[i+2]=max(0,k-12);d.data[i+3]=r()*18;
    }
    ctx.putImageData(d,0,0);paper=p;
  }
  c.fillStyle=c.createPattern(paper,'repeat');c.fillRect(0,0,W,H);
}
function stars(n,area,seed=91){
  const random=rng(seed);
  for(let i=0;i<n;i++){
    let x=random()*W,y=random()*area,z=1+random()**4*3;
    o(x,y,z,z,'#ffefc696');
    if(z>3.7){l(x-8,y,x+8,y,'#ffefc6bc',1.8);l(x,y-8,x,y+8,'#ffefc6bc',1.8)}
  }
}
function city(){
  const rand=rng(201);
  for(let i=0,x=-10;x<1660;i++){
    const w=45+rand()*80,h=110+rand()*180;
    const y=655-h;
    r(x,y,w,h,['#164b64','#17465d','#25405d','#1e445d'][i%4],3);
    if(i%2) l(x+w*.4,y,x+w*.4,y-35,'#23445c',4);
    for(let k=12;k<w-14;k+=18)for(let j=y+16;j<575;j+=24){
      if(rand()>.48)o(x+k,j,4,6.3,rand()>.38?'#ffbf68':'#67b9c2');
    }
    x+=w+3;
  }
}
function train(){
  r(0,0,W,H,g(0,800,'#291f33','#9c4939','#48272c'));
  r(88,18,1424,696,'#462738',121,'#b37245',11);
  r(113,42,1374,649,'#242639',100,'#f4ac62',6);
  c.save();r(139,68,1322,590,g(70,600,'#182f50','#195370','#468997'),73);c.clip();
  const rd=rng(4);
  for(let i=0;i<24;i++){
    const x=rd()*1600,y=rd()*240+70;
    o(x,y,rd()*200,12+rd()*23,'#314c6b5c',null,0,-.04);
  }
  city();
  for(let i=0;i<3;i++)l(0,220+i*24,W,310+i*24,'#212d43',3);
  for(const x of [215,1380]) {r(x,160,12,450,'#223345');r(x-32,195,85,8,'#293448')}
  for(const x of [340,1218]) {
    local(x,0,.3);
    r(0,0,70,650,'#f3b9910c');r(79,0,22,650,'#c9cee315');c.restore();
  }
  c.restore();
  for(const x of [0,1600]){
    local(x,0,0,x===0?1:-1,1);
    path('M0 0 H288 Q283 161 142 435 L217 791 H0Z',g(0,730,'#9b3e35','#e77440','#6e2831'),ink,6);
    for(let i=0;i<4;i++){
      const u=56*i;
      s('M'+(u+20)+' 6 Q '+(u+30)+' 169 '+(32+25*i)+' 386','#612e37',13);
      s('M'+(u+31)+' 22 Q '+(u+34)+' 186 '+(46+25*i)+' 363','#ffc26e76',5);
    }
    r(17,367,163,50,'#d9903d',24,ink,6);r(30,374,138,9,'#ffd573',8);
    c.restore();
  }
  for(const side of [-1,1]){
    const x=side===-1?-105:989;
    r(x,372,716,429,g(390,803,'#357778','#1b4855','#1b2a3f'),90,'#1c2437',9);
    r(x+12,385,692,415,null,81,'#67a196',4);
    for(let j=1;j<6;j++){
      let z=x+j*117;
      l(z,409,z,736,'#1836496e',6);
      o(z,500,13,13,'#19485a','#366877',3);
    }
  }
  r(0,-6,1600,60,'#432636',17,'#1c1c2b',6);
  r(0,38,1600,12,'#924735');r(0,31,1600,6,'#dc823e');
  r(665,0,270,94,'#2d2735',21,'#e3964a',6);
  text('N  I  G  H  T    •    0  7',800,57,22,'#fed592',800);
  l(694,72,906,72,'#a95738',3);
}
function mountain(){
  r(0,0,W,H,g(0,840,'#242240','#58376b','#e97660','#daa868'));
  o(880,206,117,117,'#ffe092');glow(880,200,198,'#ffbe7050');
  o(915,162,107,107,'#443063');stars(146,382);
  path('M0 490 L262 281 L383 410 L564 312 L795 535 L1186 267 L1440 507 L1600 426 V900 H0Z','#57436c');
  path('M0 496 L262 282 L193 387 L227 394 L0 571Z M386 412 L564 312 L545 396 L502 381 L491 411Z M1083 339 L1186 267 L1150 377 L1110 351 L1038 428Z','#ea9180');
  path('M0 522 L143 431 L364 584 L646 432 L980 613 L1276 405 L1600 549 L1600 900 H0Z','#353255');
  const rand=rng(71);
  for(let i=0;i<52;i++){
    const x=rand()*W,y=560+rand()*145;
    local(x,y,0,rand()+.32);
    path('M-48 26 L-30 -27 L-42 -22 L-11 -76 L-20 -74 L0 -119 L26 -67 L17 -73 L41 -18 L30 -27 L49 26Z','#232844');
    c.restore();
  }
  for(const x of [89,628,965,1500]){
    r(x-20,0,35,722,'#342740');r(x+5,0,7,721,'#915067');
  }
  for(const x of [0,1600]){
    local(x,0,0,x===0?1:-1,1);
    r(0,0,104,808,'#291f39');r(34,160,53,586,'#55324b',17);
    r(-48,365,612,439,'#594456',100,ink,8);r(-42,377,592,431,null,90,'#ad7469',6);
    for(let j=0;j<9;j++) l(j*59,406,j*59,700,'#49374f',5);
    c.restore();
  }
  r(0,0,1600,42,'#251d32');l(0,42,1600,42,'#914757',5);
  s('M89 102 Q328 213 628 91 Q799 165 965 91 Q1223 196 1500 97',ink,6);
  for(const [x,y] of [[181,135],[316,151],[490,139],[738,125],[867,126],[1044,119],[1196,141],[1384,129]]){
    r(x-6,y-6,14,25,ink,3);o(x,y+24,12,19,'#ffc58a');glow(x,y+22,47,'#ff9647b0');
  }
  r(699,7,202,76,'#491f38',22,ink,5);r(707,15,186,60,null,14,'#ff7452',4);
  text('ON  AIR',800,59,36,'#ffb577');
}
function bookstore(){
  r(0,0,W,H,g(0,740,'#b14f3b','#ffa062','#fdcf75'));
  o(778,360,153,153,'#fff0b9');glow(778,360,340,'#ffed998c');
  path('M0 463 L120 350 H390 V440 L709 455 L783 387 L908 457 L1023 393 L1132 432 L1320 287 L1600 374 V900 H0Z','#bb5946');
  path('M0 520 L182 433 L434 590 L634 494 L898 590 L1276 413 L1510 541 L1600 478 V900 H0Z','#713948');
  for(const x of [0,1600]){
    local(x,0,0,x===0?1:-1,1);
    r(0,0,547,724,'#562d34');r(541,0,29,737,'#ffbe71');
    const rd=rng(x+502);
    for(const y of [0,233,468]){
      for(let i=-5;i<484;){
        const w=26+rd()*47,k=64+rd()*140;
        local(i,y+230,-rd()*.085);
        r(0,-k,w,k,['#cf6d3b','#762f3e','#517571','#b04637','#e8a03e','#433446'][Math.floor(rd()*6)],4,ink,4);
        r(4,-k+15,w-8,6,'#ffc9867a');r(4,-k+26,w-8,4,'#ffe0a072');
        r(9,-k+44,w-18,k/3,'#4a263646',3);r(5,-29,w-10,6,'#fac6899a');
        c.restore();i+=w+3;
      }
      r(0,y+221,547,25,'#864037',0,ink,5);r(0,y+221,546,8,'#ce7644');
    }
    c.restore();
  }
  r(530,0,540,40,'#442430');l(534,51,1062,51,'#ffca7a',8);
  for(const x of [692,908])l(x,0,x,149,ink,3);
  local(800,145,.035);r(-160,-37,320,83,'#fff1bf',9,ink,6);
  text('打 烊 了',0,19,38,'#9f4437');c.restore();
}
function weather(story,t){
  const rd=rng(510);
  if(story.id==='train'){
    c.save();r(136,70,1328,554,null,71);c.clip();
    for(let j=0;j<76;j++){
      const x=(rd()*1780+56*t+2000)%1780-60,y=rd()*201+343,a=rd();
      o(x,y,3+a*6,3+a*4,a>.39?'#ffc687c4':'#99f7e7a0');
      if(j%5===0)glow(x,y,30,'#ffbc638c');
    }
    for(let j=0;j<195;j++){
      const x=rd()*1584,y=(rd()*610+t*(185+rd()*250))%641;
      const h=rd()*34+9;
      l(x,y,x-h*.22,y+h,'#98d9ec34',1.5+rd()*2);
    }
    for(let j=0;j<97;j++){
      const x=155+rd()*1220,y=95+(rd()*450+t*(j%11?0:10))%425;
      o(x,y,2.2,4.2,'#a1d4e965',null,null,.4);
    }
    c.restore();
  }else if(story.id==='radio'){
    const snow=fade(14,15.6,t);
    c.save();c.globalAlpha=snow;
    for(let j=0;j<276;j++){
      const x=rd()*1600+sin(rd()*15+t*.6)*47,y=(rd()*666+(rd()*48+33)*t)%725;
      const z=rd()*4+1.8;
      o(x,y,z,z,'#fff1d9cb');
      if(j%7===0)glow(x,y,9,'#fff0dd94');
    }
    c.restore();
  }else{
    for(let j=0;j<47;j++){
      const x=584+rd()*444+sin(rd()*15+t*.3)*27,y=(rd()*650+9*t)%685;
      const z=rd()*3+1;
      o(x,y,z,z,'#fffadaab');
    }
  }
}

function table(story,t){
  const radio=story.id==='radio';
  r(-8,722,1620,190,g(719,904,radio?'#96605b':'#cf7c45','#74393a','#2e2133'),1,'#281c2e',9);
  r(0,726,1600,9,radio?'#d49373':'#ffc178');
  const rand=rng(105);
  for(let j=0;j<40;j++){
    const x=rand()*1600,y=738+rand()*159;
    l(x,y,x+42+rand()*292,y,'#351e323e',2+rand()*2);
  }
  for(const x of [570,1030]){
    const sign=x<800?1:-1;
    local(x,762,0,sign,1);
    o(0,8,111,21,'#261c3260');o(0,2,97,20,'#e69b5b',ink,5);
    o(0,-3,78,13,'#643236');
    o(-67,-49,29,30,'#e1af75',ink,5);o(-66,-49,17,17,'#58343b',ink,4);
    pCup(x);c.restore();
  }
  if(story.id==='train'){
    glow(801,724,270,'#ffb03071');
    o(800,758,116,24,'#391f3150');
    o(800,735,84,22,'#663135',ink,8);o(800,728,69,15,'#df7940',ink,5);
    r(787,499,26,231,'#af6639',10,ink,7);r(795,498,7,226,'#f69a49',5);
    glow(800,508,247,'#f8863282');glow(803,519,130,'#ffd354ae');
    o(800,538,33,38,'#fff0ac','#ffcb5b',5);
    path('M742 406 Q802 393 858 406 L920 543 Q800 577 680 543Z',g(400,557,'#f68941','#ffc771','#ffcc6b'),'#572e32',7);
    for(let i=-4;i<5;i++)l(800+i*12,411,800+i*25,543,'#b8552f69',4);
    s('M682 532 Q798 563 917 532','#ffeda5',9);
    o(800,400,10,9,'#dc8643',ink,4);
    local(324,803,-.1);r(-132,-37,264,82,'#ffe29e',9,'#613332',5);
    r(-130,-34,52,76,'#d95935',7);
    text(' 07  /  23      →      雨 港',18,14,18,'#664235');
    l(-52,-15,112,-15,'#bf6640',2);l(-52,25,112,25,'#bf6640',2);c.restore();
  }else if(radio){
    local(802,808,-.012);
    r(-166,-96,332,146,'#433040',24,ink,8);r(-152,-84,304,66,'#281f30',12,ink,4);
    for(let i=-8;i<9;i++)r(15*i-6,-36,10,-(12+sin(t*9+i)*9+sin(t*6+i/2)*7),'#fa9056',4);
    for(let i=-3;i<4;i++)o(39*i,16,10,10,i%2?'#e88955':'#67aaa4',ink,3);
    c.restore();
    for(const sgn of [-1,1]){
      local(800+sgn*117,692,-sgn*.29);
      r(-12,-118,24,180,'#ad7264',12,ink,7);
      r(-36,-186,72,145,'#373346',33,ink,8);r(-24,-174,48,90,'#605561',20);
      for(let k=0;k<6;k++)l(-19,-154+k*12,19,-154+k*12,ink,4);
      o(0,-64,7,7,'#ff8f47');c.restore();
    }
  }else{
    local(800,706,0);
    for(let j=0;j<7;j++){
      local(0,-28,cos(j*12)*.24+.13*sin(t*.9+j),1,1);
      const x=(j-3)*30,y=-(j%3)*28-115;
      s('M0 0 Q'+x+' -49 '+x+' '+y,'#244b3d',7);
      o(x,y,24,47,j%2?'#569460':'#236157','#253238',5,.13*j-.55);
      l(x,y+28,x,y-18,'#a2bc67',3);
      c.restore();
    }
    path('M-84 -90 H84 L56 41 H-56Z','#d46139',ink,6);
    r(-94,-98,188,37,'#f3874c',14,ink,7);
    s('M-37 -43 L32 -43 L32 14 H-35Z M-13 -34 L-6 -9 L12 -25','#ffc572',5);
    c.restore();
  }
  function pCup(x){
    path('M-63 -77 L60 -77 Q53 1 34 3 Q0 13 -38 2 Q-58 -6 -63 -77Z',x<800?'#f4d698':'#4e9394',ink,6);
    o(0,-77,63,14,'#f8dfb6',ink,6);o(0,-74,50,7,'#60343b');
    s('M-50 -36 Q-3 -20 53 -35',x<800?'#d76a36':'#ffc278',7);
    for(let j=0;j<2;j++){
      const dx=sin(t*2+j*5)*12+j*22-9;
      s('M'+dx+' -102 q18 -13 2 -34 t7 -45','#ffeec14b',5);
    }
  }
}

import {drawCast} from './cast.js';
function poseFor(story,row,side,t,idx) {
  const secs=t/1000, who=row.side===side, progress=(t-row.start)/(row.end-row.start);
  const age=(t-row.start)/1000;
  const beat=fade(0,.12,age)*(1-fade(.65,1,progress));
  const inflect=/[?？!！]/.test(row.text);
  const left=side==='L', z=left?.6:2.4;
  const wow=who?(.12+(inflect?.82:0))*beat:row.moment?.94*beat:0;
  const talk=who&&row.text!=='……'?beat*(.28+.7*abs(sin(21*secs+z)*.7+sin(9*secs)*.39)):0;
  const blink=(secs+z)%3.9;
  const lid=clamp(abs(blink-.3)*12);
  const dip=(who?sin(age*9+z)*.8:cos(age*5+z)*.6)*beat;
  const smile=idx>=story.lines.length-2?.95*fade(.12,.5,age):.18;
  // A visual cue deliberately outside the director's subtitle vocabulary.
  const hush=story.id==='kiosk'&&!left?fade(8.2,9,secs)*(1-fade(11.8,13.2,secs)):0;
  const tear=hush?fade(8.9,9.4,secs)*(1-fade(11.1,12.2,secs)):0;
  const drop=hush?fade(9.3,11.35,secs):0;
  return {talk:talk*(1-.47*hush),wow,lid:lid*(1-.25*hush),dip,smile,hush,tear,drop,look:sin(secs*3+z)*.45+.45};
}
export function stage(context,story,ms) {
  c=context;c.lineJoin='round';c.lineCap='round';
  const t=ms/1000;
  if(setId!==story.id){
    bg=canvas();c=bg.getContext('2d');c.lineJoin='round';c.lineCap='round';
    if(story.id==='train')train();
    else if(story.id==='radio')mountain();
    else bookstore();
    setId=story.id;c=context;
  }
  c.drawImage(bg,0,0);
  weather(story,t);
  const idx=atLine(story.lines,ms), row=story.lines[idx];
  const tools={path,s,l,o,r,local,g,ink};
  drawCast(c,tools,story.faces[0],true,t,poseFor(story,row,'L',ms,idx));
  drawCast(c,tools,story.faces[1],false,t,poseFor(story,row,'R',ms,idx));
  table(story,t);
  if(story.id==='train'){glow(805,534,401,'#ffad4822');glow(787,455,198,'#ff8c2d1d')}
  const vignette=c.createRadialGradient(800,419,350,800,419,915);
  vignette.addColorStop(0,'#130d2300');vignette.addColorStop(1,'#0c0e214c');
  c.fillStyle=vignette;c.fillRect(0,0,W,H);
  grain();
}

export function frame(ctx,source,shot,framing=null) {
  const sw=source.videoWidth||source.displayWidth||source.width,sh=source.videoHeight||source.displayHeight||source.height;
  const w=ctx.canvas.width,h=ctx.canvas.height;
  const spot=shot==='W'?.5:shot==='L'?.25:.75;
  const opt=shot==='W'?{w:1,x:0,y:.5}:framing?.[shot]??{w:.56,x:0,y:.394};
  const width=min(sh*w/h,sw*opt.w),height=width*h/w;
  const sx=max(0,min(sw-width,sw*(spot+opt.x)-width*.5));
  const sy=max(0,(sh-height)*opt.y);
  ctx.drawImage(source,sx,sy,width,height,0,0,w,h);
}
export function writeLine(ctx,story,ms){
  const row=story.lines[atLine(story.lines,ms)];
  if(ms<row.start||ms>=row.end)return;
  c=ctx;
  const compact=ctx.canvas.id==='monitor'&&ctx.canvas.clientWidth<570;
  const unit=compact?912:1280,scale=ctx.canvas.width/unit;
  local(0,0,0,scale);
  const name=nameOf(story,row.side);
  const right=row.side==='R';
  const words=Array.from(row.text);
  const parts=[];
  c.font='700 36px '+FONTS;
  let part='';
  for(const ch of words){
    if(c.measureText(part+ch).width>unit-238){parts.push(part);part=''}
    part+=ch;
  }
  if(part)parts.push(part);
  const k=min(3,parts.length);
  if(k<1){c.restore();return}
  if(parts.length>3){
    const page=min(Math.ceil(parts.length/3)-1,Math.floor((ms-row.start)/(row.end-row.start)*Math.ceil(parts.length/3)));
    parts.splice(0,page*3);parts.length=min(3,parts.length);
  }
  const rw=max(...parts.map(v=>c.measureText(v).width));
  c.font='700 26px '+FONTS;
  const tag=c.measureText(name).width+31;
  const w=rw+tag+77,h=parts.length*45+31;
  const y=unit*9/16-h-(compact?20:43),x=unit*.5-w/2;
  r(x,y,w,h,'#14131ddd',18);
  r(x+16,y+h/2-22,tag,44,right?'#9edcd3':'#ffcd82',10);
  text(name,x+16+tag/2,y+h/2+9,26,'#271f27');
  parts.forEach((part,i)=>text(part,x+tag+35,y+51+i*45,36,'#fff6df',700,'left'));
  c.restore();
}

