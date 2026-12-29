'use strict';
const ReviewPlots=(()=>{
 const mint='#79ebd3',amber='#ffbb7e',muted='#b0c9d5',violet='#dbbcff';
 const mono='12px Consolas,monospace';
 const stops=[[0,5,22,34],[1.15,9,31,46],[1.75,15,47,62],[2.4,29,77,88],[3.2,53,122,122],[4.3,96,184,166],[5.5,204,224,189],[7.1,255,244,195]];
 const colors=Array.from({length:256},(_,k)=>{
   const v=k/24;
   const j=stops.findIndex(x=>x[0]>=v);
   if(j<=0)return stops[j<0?stops.length-1:0].slice(1);
   const a=stops[j-1],b=stops[j];
   return a.slice(1).map((x,i)=>Math.round(x+(b[i+1]-x)*(v-a[0])/(b[0]-a[0])));
 });
 const cache=new WeakMap();
 function raster(s,width){
   // Pool to the target pixel width for small displays. Keep a narrow peak visible.
   const n=Math.min(s.cols,width),t=cache.get(s);
   if(t&&t.width===n)return t;
   const cv=document.createElement('canvas');cv.width=n;cv.height=s.bands;
   const c=cv.getContext('2d'),img=c.createImageData(n,s.bands);
   for(let y=0;y<s.bands;y++)for(let x=0;x<n;x++){
     let high=0,offset=(s.bands-1-y)*s.cols;
     for(let j=Math.floor(x*s.cols/n);j<Math.floor((x+1)*s.cols/n);j++)high=Math.max(high,s.map[offset+j]);
     const i=(y*n+x)*4,col=colors[high];
     img.data[i]=col[0];img.data[i+1]=col[1];img.data[i+2]=col[2];img.data[i+3]=255;
   }
   c.putImageData(img,0,0);cache.set(s,cv);return cv;
 }
 function prepare(canvas){
   const w=canvas.clientWidth,h=canvas.clientHeight,scale=Math.min(window.devicePixelRatio||1,2);
   canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
   const c=canvas.getContext('2d');c.scale(scale,scale);c.font=mono;c.textBaseline='middle';
   return {w,h,c,scale};
 }
 function line(c,x,y,u,v,col,width=1){
   c.beginPath();c.strokeStyle=col;c.lineWidth=width;c.moveTo(x,y);c.lineTo(u,v);c.stroke();
 }
 function label(c,text,x,y,col=muted,align='left'){
   c.fillStyle=col;c.textAlign=align;c.fillText(text,x,y);
 }
 function bounds(canvas,full){
   const w=canvas.clientWidth;return {x0:36,x1:w-13,t0:full?0:12,span:full?32:8};
 }
 function timeAt(canvas,clientX,full){
   const {x0,x1,t0,span}=bounds(canvas,full);
   const x=clientX-canvas.getBoundingClientRect().left;
   return t0+Math.max(0,Math.min(1,(x-x0)/(x1-x0)))*span;
 }
 function map(canvas,result,focus,full){
   const {w,h,c,scale}=prepare(canvas),{x0,x1,t0,span}=bounds(canvas,full);
   const width=x1-x0,y0=24,bottom=h-22,gap=9,bh=(bottom-y0-gap)/2;
   const x=t=>x0+(t-t0)/span*width;
   const {paired,contrast,model}=result.summary;
   const n=w>460?8:4;
   for(let m=0;m<2;m++){
     const y=y0+(bh+gap)*m;
     const source=raster(result.spec[m],Math.ceil(width*scale*32/span));
     c.drawImage(source,source.width*t0/32,0,source.width*span/32,source.height,x0,y,width,bh);
     label(c,m?'L1':'H1',0,y+bh/2,m?amber:mint);
     label(c,'360',30,y+5,muted,'right');label(c,'10',30,y+bh-6,muted,'right');
     for(let k=0;k<=n;k++)line(c,x(t0+span*k/n),y,x(t0+span*k/n),y+bh,'#b2d5e02a');
     if(full){
       line(c,x(12),y,x(12),y+bh,'#d4fbff80');
       line(c,x(20),y,x(20),y+bh,'#d4fbff80');
     }
   }
   label(c,'Hz',2,10);
   for(let k=0;k<=n;k++){
     const t=t0+span*k/n;
     label(c,k===n?t+'s':String(t),x(t),h-7,muted,'center');
   }
   const marks=[[paired.sec,mint,'双'],[contrast.sec,amber,'单']];
   if(model)marks.push([model.peakSec,violet,'模']);
   const cx=x(focus.sec),box=Math.max(x0+29,Math.min(x1-29,cx));
   for(const [sec,color,name] of marks){
      if(sec<t0||sec>t0+span)continue;
      const col=x(sec);
      c.setLineDash([3,4]);line(c,col,y0,col,bottom,color,1.25);c.setLineDash([]);
      if(Math.abs(col-box)>39)label(c,name,col,11,color,'center');
   }
   c.fillStyle='#e6fff31e';c.fillRect(Math.max(x0,x(focus.start)),y0,Math.min(x1,x(focus.end))-Math.max(x0,x(focus.start)),bottom-y0);
   line(c,cx,y0,cx,bottom,'#f7ffff',1.5);
   c.fillStyle='#e1f6f1';c.beginPath();c.roundRect(box-29,0,58,20,5);c.fill();
   label(c,focus.sec.toFixed(3)+'s',box,10,'#123642','center');
 }
 function trace(canvas,result,focus){
   const {w,h,c}=prepare(canvas),middle=Math.round(focus.sec*1024);
   const channels=[0,1].map(m=>result.white[m].slice(middle-82-(m?focus.lag:0),middle+82-(m?focus.lag:0)));
   const max=Math.max(1,...channels.flatMap(z=>Array.from(z,Math.abs)));
   for(let j=0;j<9;j++)line(c,w*j/8,3,w*j/8,h-3,'#36566177');
   line(c,0,h/2,w,h/2,'#5a7380');
   for(let m=0;m<2;m++){
     c.strokeStyle=m?amber:mint;c.lineWidth=w<480?1.3:1.65;c.beginPath();
     channels[m].forEach((z,i)=>{
       const x=i*w/(2*82-1),y=h/2-z*(h/2-5)/max;
       if(!i)c.moveTo(x,y);else c.lineTo(x,y);
     });
     c.stroke();
   }
 }
 function curve(canvas,model){
   const {w,h,c}=prepare(canvas),values=model.shifts.map(k=>k.score),min=Math.min(...values),max=Math.max(...values);
   const x=k=>48+(w-65)*(k.ms+100)/200,y=k=>14+(h-43)*(max-k.score)/Math.max(.01,max-min);
   for(const v of [-100,-50,0,50,100]){
     const a=x({ms:v});line(c,a,12,a,h-27,'#d7e6e6');label(c,''+v,a,h-10,'#446271','center');
   }
   for(const v of [max,min])label(c,v.toFixed(2),42,y({score:v}),'#446271','right');
   let prev;
   for(const k of model.shifts){
     if(prev)line(c,x(prev),y(prev),x(k),y(k),'#8761ad',1.8);
     c.fillStyle=k.samples===0?'#bb5618':'#734e99';c.beginPath();c.arc(x(k),y(k),3.3,0,Math.PI*2);c.fill();prev=k;
   }
 }
 return {map,trace,timeAt,curve};
})();
