/* Linear light, CIELAB and the CIEDE2000 metric. No graphics or network dependency. */
(() => {
  'use strict';
  const {abs, cbrt, exp, hypot, sqrt, sin, cos, atan2, PI} = Math;
  const rad = PI/180, tau = 2*PI;
  const lerp = (a,b,t) => a + (b-a)*t;
  function mix(a,b,t) {return Array.from(a,(x,i) => lerp(x,b[i],t))}
  function interpolate(ys,xs,x) {
    let left=0, right=xs.length-1;
    if (x<xs[0] || x>xs[right]) throw new RangeError('波长不在测量范围内');
    while (right>left+1) {
      const mid=(left+right)>>1;
      if (xs[mid]<=x) left=mid; else right=mid;
    }
    return lerp(ys[left],ys[right],(x-xs[left])/(xs[right]-xs[left]));
  }
  function lab(xyz,white) {
    function f(t) {return t>(6/29)**3 ? cbrt(t): t*841/108+4/29}
    const x=f(xyz[0]/white[0]),y=f(xyz[1]/white[1]),z=f(xyz[2]/white[2]);
    return [116*y-16,500*(x-y),200*(y-z)];
  }
  function inverse([L,a,b],w) {
    const y=(L+16)/116, t=[y+a/500,y,y-b/200];
    return t.map((f,i) => (f>6/29 ? f**3 : (f-4/29)*108/841)*w[i]);
  }
  function de([l1,aa1,b1],[l2,aa2,b2]) {
    const p=((hypot(aa1,b1)+hypot(aa2,b2))/2)**7;
    const g=1.5-.5*sqrt(p/(p+25**7));
    const a1=g*aa1, a2=g*aa2;
    const c1=hypot(a1,b1), c2=hypot(a2,b2);
    const h1=c1===0 ? 0 : (atan2(b1,a1)+tau)%tau, h2=c2===0 ? 0 : (atan2(b2,a2)+tau)%tau;
    let dh=h2-h1,h=h1+h2;
    if (!c1 || !c2) dh=0;
    else if (abs(dh)<=PI+2e-15) h/=2;
    else {
      dh+=dh<0 ? tau:-tau;
      h=h/2+(h<tau? PI:-PI);
    }
    const t=1-.17*cos(h-30*rad)+.24*cos(2*h)+.32*cos(3*h+6*rad)-.20*cos(4*h-63*rad);
    const dis=((l1+l2)/2-50)**2,C=(c1+c2)/2;
    const l=(l2-l1)/(1+.015*dis/sqrt(20+dis)),c=(c2-c1)/(1+.045*C);
    const H=2*sqrt(c1*c2)*sin(dh/2)/(1+.015*C*t);
    const r=-2*sqrt(C**7/(C**7+25**7))*sin(PI/3*exp(-(((h/rad-275)/25)**2)));
    return sqrt(l*l+c*c+H*H+r*c*H);
  }
  function uv([x,y,z]) {const d=x+15*y+3*z;return [4*x/d,9*y/d]}
  function distance(x,y) {
    let s=0;
    for(let i=0;i<x.length;i++)s+=(x[i]-y[i])**2;
    return sqrt(s);
  }
  function lamp(power,cmf,offset=0) {
    const n=power.length,mat=[new Float64Array(n),new Float64Array(n),new Float64Array(n)],w=[0,0,0];
    for(let i=0;i<n;i++)for(let k=0;k<3;k++) w[k]+=mat[k][i]=power[i]*cmf[offset+i][k];
    if(!w.every(v=>v>0 && Number.isFinite(v))) throw new Error('光谱需要在可见波段有有效的光强。');
    const norm=100/w[1],white=w.map(v=>v*norm);
    const spd=Float64Array.from(power,p=>p*norm);
    for(let k=0;k<3;k++)for(let j=0;j<n;j++)mat[k][j]*=norm;
    function xyz(r) {
      if(r.length!==n)throw new RangeError('光谱与样片的波长范围不一致。');
      let x=0,y=0,z=0;
      for(let i=0;i<n;i++) {x+=r[i]*mat[0][i]; y+=r[i]*mat[1][i];z+=r[i]*mat[2][i]}
      return [x,y,z];
    }
    return {xyz,white,spd,mat,uv:uv(white),lab:r=>lab(xyz(r),white)};
  }
  function blend(lamps,shares,cmf,offset=0) {
    const spd=new Float64Array(lamps[0].spd.length);
    for(let j=0;j<lamps.length;j++) for(let i=0;i<spd.length;i++) spd[i]+=lamps[j].spd[i]*shares[j];
    return lamp(spd,cmf,offset);
  }
  function path(a,b,t) {
    const w=mix(a[2],b[2],t);
    const colors=[0,1].map(j=>lab(mix(a[j],b[j],t),w));
    return {w,colors,delta:de(...colors)};
  }
  const clip=v=>Math.min(1,Math.max(0,v));
  function render(labColor) {
    // Display approximation: retain Lab coordinates, change the display white to D65.
    const [x,y,z]=inverse(labColor,[.9504559271,1,1.0890577508]);
    const lin=[ 3.24096994*x-1.53738318*y-.49861076*z,
               -.96924364*x+1.8759675*y+.04155506*z,
                .05563008*x-.20397696*y+1.05697151*z];
    const rgb=lin.map(v=>Math.round(255*clip(v<=.0031308 ? 12.92*v:1.055*v**(1/2.4)-.055)));
    return {rgb,css:'rgb('+rgb.join(',')+')',clipped:lin.some(x=>x<-.0001||x>1.0001)};
  }
  function quantile(arr,t=.95) {
    const data=Array.from(arr).sort((a,b)=>a-b), x=(data.length-1)*t;
    return lerp(data[Math.floor(x)],data[Math.ceil(x)],x%1);
  }
  function cumulative(a,b,r,k=2) {
    let h=0;
    const shifts=[],parts=[];
    for(let i=0;i<r.length-1;i++){
      h+=b.mat[k][i]/b.white[k]-a.mat[k][i]/a.white[k];
      shifts.push(h); parts.push((r[i]-r[i+1])*h);
    }
    return {shifts,parts};
  }
  const api={de,lab,inverse,mix,lerp,lamp,uv,distance,blend,render,path,quantile,interpolate,cumulative};
  if(typeof module!=='undefined')module.exports=api;else globalThis.Optics=api;
})();
