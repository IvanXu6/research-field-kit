'use strict';
// All dimensions in mm. Both outlines are monotone in height with a clear vertical spine.
const SheetGeometry=(()=>{
 const delta=(a,b)=>a.map((v,i)=>v-b[i]);
 const norm=v=>Math.hypot(...v);
 const area=p=>p.reduce((sum,[x,y],i)=>{const [u,v]=p[(i+1)%p.length];return sum+x*v-y*u;},0)*.5;
 function bounds(p){
  const x=p.map(a=>a[0]),y=p.map(a=>a[1]);return {left:Math.min(...x),right:Math.max(...x),lo:Math.min(...y),hi:Math.max(...y)};
 }
 function support(m){
  const p=[],r=m.t/2;
  let total=0,cx=0,cz=0,cy=0;
  m.cuts.forEach((cut,k)=>{
   for(let j=0;j<cut.length;j++){
    const [a,b]=cut[j],[c,d]=cut[(j+1)%cut.length];
    if(Math.abs(b)<1e-6)for(const s of [-r,r])p.push(k?[s,a]:[a,s]);
    const f=(a*d-b*c)/6;
    if(k)cz+=f*(a+c);else cx+=f*(a+c);
    cy+=f*(b+d);total+=3*f;
   }
  });
  const det=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function chain(points){
   const part=[];for(const q of points){
    while(part.length>1&&det(part.at(-2),part.at(-1),q)<=0)part.pop();
    part.push(q);
   }part.pop();return part;
  }
  p.sort(([a,b],[c,d])=>a-c||b-d);
  const hull=chain(p).concat(chain(p.slice().reverse()));
  const center=[cx/total,cy/total,cz/total],foot=[center[0],center[2]];
  const margin=Math.min(...hull.map((v,i)=>{const end=hull[(i+1)%hull.length];return det(v,end,foot)/norm(delta(end,v));}));
  return {center,hull,margin};
 }

 return {bounds,support,area};
})();
if(typeof module!=='undefined')module.exports=SheetGeometry;
