/* Botanical reliefs drawn procedurally for this desk. The silhouettes, folds and stems are
   illustrations. Only the colour of the unshaded swatch comes from a calculated colour. */
(() => {
  'use strict';
  const TAU=Math.PI*2, {sin,cos,abs,sqrt,max,min}=Math;
  let state=1;
  function rnd(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
  function between(lo,hi){return lo+(hi-lo)*rnd()}
  function plate(w=1024,h=w) {const el=document.createElement('canvas');el.width=w;el.height=h;return el}
  const ink=(value,a=1)=>'rgba('+value+','+value+','+value+','+a+')';
  function grad(ctx,x0,y0,x1,y1,stops) {
    const g=ctx.createLinearGradient(x0,y0,x1,y1);
    for(const [p,c] of stops)g.addColorStop(p,typeof c==='number'?ink(c):c);
    return g;
  }
  function path(ctx,points) {
    ctx.beginPath();ctx.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
  }
  function petal(ctx,len,w,angle,ruffle=true,inner=0) {
    const phase=TAU*rnd(),tilt=between(-.29,.29),flow=between(-.4,.4);
    const n=ruffle ? Math.round(between(20,32)):39;
    const edge=[];
    for(let j=0;j<=n;j++) {
      const u=j/n*2-1;
      const roundness=sqrt(max(0,1-u*u));
      let r=ruffle ? .72+.24*roundness : .56+.48*roundness-.052*Math.exp(-(u*u)/.033);
      const x=w*u*(1+.02*sin(10*u+phase)) + tilt*w;
      const y=-r*len-w*(ruffle?(sin(4*u+phase)*.093+cos(u*11-phase)*.045+sin(16*u+phase)*.053+between(-.048,.059)):(.026*sin(7*u+phase)+.009*sin(19*u+phase)));
      if (j && ruffle){
        const v=edge[edge.length-1],f=between(.28,.8);
        edge.push([v[0]+f*(x-v[0])+between(-.013,.013)*w,v[1]+f*(y-v[1])+between(.012,.085)*w]);
      }
      edge.push([x,y]);
    }
    ctx.save();ctx.rotate(angle);
    const first=edge[0],last=edge[edge.length-1];
    const start=[flow*w*.35,-len*.025];
    ctx.beginPath();
    ctx.moveTo(...start);ctx.bezierCurveTo(-w*.38,-len*.26,first[0]-w*.15,-len*.39,...first);
    for(const p of edge)ctx.lineTo(...p);
    ctx.bezierCurveTo(last[0]+w*.1,-len*.45,w*.5,-len*.37,...start);
    const base=between(40,70)-12*inner,rim=between(176,210);
    ctx.fillStyle=grad(ctx,0,0,tilt*w,-len,[[0,base],[.31,base+16],[.57,base+40],[.84,rim-18],[1,rim]]);
    ctx.shadowColor='rgba(0,0,0,'+(ruffle?.34:.37)+')';ctx.shadowBlur=len*.042;ctx.shadowOffsetY=len*.028;
    ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.shadowColor='transparent';
    ctx.clip();
    const bends=between(.16,.33);
    function vein(x,y,t,off=0){
      const mx=(x*.52+flow*w*.4) + off;
      const k=t*(1-t);
      return [x*t+flow*w*k+(mx-x*.5)*k*bends+(off?off*t:0), y*t+(x/len)*k*w*.3];
    }
    for(let i=0;i<edge.length-1;i++){
      const p=edge[i],z=edge[i+1], t=(i/(edge.length-1)-.5)*2;
      const lift=sin(8*t+phase)*.15+.1*sin(17*t+phase*1.6)+.09*cos(23*t-phase)+.077*sin(t*37+phase)+between(-.05,.05);
      const col=lift>=0?255:0;
      ctx.fillStyle=grad(ctx,0,-len*.2,0,-len,[[0,ink(col,0)],[.56,ink(col,abs(lift)*.65)],[1,ink(col,abs(lift)*.78)]]);
      const a=vein(...p,.36),b=vein(...z,.36);
      ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(...a,...p);ctx.lineTo(...z);ctx.quadraticCurveTo(...b,0,0);ctx.fill();
      if (i%2===0 || !ruffle) {
        const count=ruffle?4:7;
        for(let m=0;m<count;m++) {
          const xx=p[0]+(z[0]-p[0])*rnd(),yy=p[1]+(z[1]-p[1])*rnd();
          const shade=rnd()>.51?255:0;
          ctx.strokeStyle=ink(shade,between(.035,.17));ctx.lineWidth=between(.18,.85);
          const at=between(.16,.57);
          ctx.beginPath();ctx.moveTo(...vein(xx,yy,at));
          ctx.quadraticCurveTo(...vein(xx,yy,(at+1)*.5,between(-3,3)),xx,yy);
          ctx.stroke();
        }
      }
    }
    const veils=ruffle?8:6;
    for(let i=0;i<veils;i++) {
      const u=between(-1,1),x=w*(u+tilt),span=between(.08,.4)*w;
      const a=between(.11,.22);
      ctx.fillStyle=grad(ctx,x-span,0,x+span,span*.22,[[0,ink(0,0)],[.42,ink(0,a)],[.56,ink(255,a)],[1,ink(255,0)]]);
      ctx.beginPath();ctx.moveTo(0,-len*.16);ctx.quadraticCurveTo(x*.5,-len*.4,x-span,-len*1.13);
      ctx.lineTo(x+span,-len*1.13);ctx.quadraticCurveTo(x,-len*.45,0,-len*.16);ctx.fill();
    }
    path(ctx,edge);ctx.strokeStyle=ink(250,.68);ctx.lineWidth=1.45;ctx.stroke();
    ctx.restore();
  }
  function blossom(ctx,x,y,radius,angle,kind) {
    ctx.save();
    ctx.translate(x,y);ctx.rotate(angle);
    if(kind==='carnation') {
      const rings=[[1,14,.415],[.83,13,.39],[.72,11,.46],[.59,10,.50],[.48,9,.51],
                   [.38,8,.57],[.29,7,.62],[.22,6,.66],[.16,5,.76],[.106,4,.8],[.071,3,.75]];
      let offset=0;
      for(const [r,n,span] of rings) {
        offset+=between(.26,.65);
        const anchor=between(-.05,.05)*radius;
        ctx.save();ctx.translate(anchor*(1-r),r*.03*radius);
        for(let i=0;i<n;i++) {
          const l=radius*r*between(.89,1.09);
          petal(ctx,l,span*l*between(.77,1.14),offset+(i+between(-.18,.18))*TAU/n,true,1-r);
        }
        ctx.restore();
      }
    } else {
      ctx.beginPath();ctx.arc(0,0,radius*.35,0,TAU);ctx.fillStyle=ink(79);ctx.fill();
      for(let i=0;i<4;i++) {
        ctx.save();ctx.rotate(i*TAU/4+between(-.09,.09));ctx.translate(0,-radius*.015);
        petal(ctx,radius*between(.91,1.05),radius*between(.56,.65),0,false);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  const stocks=[[245,677,165,-.10],[729,290,178,.36],[623,755,236,-.42],
                [316,327,228,-.29],[495,514,294,.19]];
  const reliefs={};
  function relief(kind) {
    if(reliefs[kind])return reliefs[kind];
    const f=plate(),ctx=f.getContext('2d',{willReadFrequently:true});
    state=kind==='stock'?302041:85792;
    if(kind==='stock') for (const p of stocks) blossom(ctx,...p,kind);
    else blossom(ctx,510,510,436,-.75,kind);
    const field=ctx.getImageData(0,0,1024,1024);
    for(let i=0;i<field.data.length;i+=4){
      if(!field.data[i+3])continue;
      field.data[i]=field.data[i]+(rnd()+rnd()+rnd()-1.5)*9;
    }
    reliefs[kind]=field;
    return field;
  }
  function centre(c,x,y,r,theta){
    c.save();c.translate(x,y);c.rotate(theta);
    const disk=c.createRadialGradient(0,0,2,0,0,r*.165);
    disk.addColorStop(0,'#a5b773');disk.addColorStop(.29,'#57312e');disk.addColorStop(1,'rgba(94,43,64,0)');
    c.fillStyle=disk;c.fillRect(-r*.3,-r*.3,r*.6,r*.6);
    for(let i=0;i<9;i++){
      c.rotate(.75);
      const e=r*between(.032,.117);
      c.strokeStyle='#c3ba83';c.lineWidth=r*.009;
      c.beginPath();c.moveTo(0,0);c.lineTo(0,-e);c.stroke();
      c.fillStyle=rnd()<.5?'#eac076':'#ffdf96';
      c.beginPath();c.ellipse(0,-e,r*.011,r*.026,.3,0,TAU);c.fill();
    }
    c.restore();
  }
  const flowers=new Map();
  function tinted(kind,rgb) {
    const key=kind+rgb.join(',');
    if(flowers.has(key))return flowers.get(key);
    const f=plate(),ctx=f.getContext('2d'),base=relief(kind).data;
    const img=ctx.createImageData(1024,1024);
    const map=new Uint8ClampedArray(3*256);
    for(let i=0;i<=255;i++){
      for(let k=0;k<3;k++){
        const q=i/176;
        map[i*3+k]=q<1 ? rgb[k]*(.15+.85*q**([.82,1.17,1.42][k])) :
          rgb[k]+(255-rgb[k])*((i-176)/79)**1.32*(kind==='stock'?.50:.84);
      }
    }
    for(let i=0;i<base.length;i+=4){
      if(!base[i+3])continue;
      const j=base[i]*3;
      img.data[i]=map[j];img.data[i+1]=map[j+1];img.data[i+2]=map[j+2];img.data[i+3]=base[i+3];
    }
    ctx.putImageData(img,0,0);
    if(kind==='stock'){state=15;for(const st of stocks)centre(ctx,...st)}
    if(flowers.size>=7) flowers.delete(flowers.keys().next().value);
    flowers.set(key,f);
    return f;
  }
  function foliage(ctx,w,h,stock) {
    state=786;
    ctx.save();ctx.translate(w*.5,h*.5);
    const unit=min(h/800,w/1000);
    ctx.scale(unit,unit);
    const bottom=h*.65/unit;
    ctx.lineCap='round';ctx.lineWidth=14;
    ctx.strokeStyle=stock?'#506a57':'#566d58';
    ctx.beginPath();ctx.moveTo(-4,65);ctx.bezierCurveTo(-36,246,0,340,36,bottom);ctx.stroke();
    ctx.strokeStyle='#93a885';ctx.lineWidth=4;ctx.stroke();
    function leaf(x,y,angle,L,B) {
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      const g=grad(ctx,-B,0,B,0,[[0,'#385846'],[.46,'#46654f'],[.486,'#82947a'],[.78,'#789073'],[1,'#b5bea2']]);
      ctx.fillStyle=g;
      ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-B,-L*.32,-B*.6,-L*.69,0,-L);
      ctx.bezierCurveTo(B*.18,-L*.77,B*1.22,-L*.35,0,0);ctx.fill();
      ctx.clip();
      ctx.strokeStyle='rgba(255,250,198,.22)';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-3,-L*.57,0,-L);ctx.stroke();
      for(let i=0;i<60;i++){
        const pos=between(-B*.6,B*.6);
        ctx.strokeStyle=ink(rnd()>.5?255:0,rnd()*.09);ctx.lineWidth=between(.3,1.5);
        ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(1.4*pos,-L*.38,0,-L);ctx.stroke();
      }
      ctx.restore();
    }
    leaf(22,420,1.12,504,stock?88:42);
    leaf(32,440,-1.31,448,stock?62:36);
    leaf(-8,340,-.93,466,stock?74:27);
    leaf(-4,322,.94,447,stock?61:22);
    if(stock){leaf(10,350,-.5,690,62);leaf(5,350,.46,636,61)}
    ctx.restore();
  }
  function draw(canvas,kind,rgb) {
    const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d');
    const stock=kind==='stock';
    const bg=ctx.createRadialGradient(w*.48,h*.48,h*.03,w*.57,h*.42,max(w,h)*.82);
    bg.addColorStop(0,stock?'#729079':'#385246');
    bg.addColorStop(.75,stock?'#354d44':'#172e2a');
    bg.addColorStop(1,'#142424');
    ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    foliage(ctx,w,h,stock);
    const art=tinted(kind,rgb);
    const size=min(w*(stock?.98:.965),h*(stock?1.06:1));
    ctx.save();ctx.translate(w*.5,h*.505);
    ctx.shadowColor='rgba(5,17,10,.46)';ctx.shadowBlur=size*.041;ctx.shadowOffsetX=size*.018;ctx.shadowOffsetY=size*.031;
    ctx.drawImage(art,-size/2,-size/2,size,size);ctx.restore();
  }
  globalThis.Botany={draw};
})();
