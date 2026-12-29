/* The selected index is in data space. The full-resolution table drives comparisons.
   Long lines preserve the minimum and maximum in each pixel bucket, including gaps. */
(function(G){
'use strict';
const paths={
 open:'M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M12 15V4m-5 5 5-5 5 5',
 down:'m6 9 6 6 6-6',arrow:'M6 18 18 6M7 6h11v11',edit:'M4 20l4.5-1L20 7.5a2.12 2.12 0 0 0 0-3l-.5-.5a2.12 2.12 0 0 0-3 0L5 15.5zM14 6.5l4 4',
 undo:'M9 5 4 10l5 5M4 10h9a6 6 0 0 1 0 12h-2',
 prev:'m15 5-7 7 7 7',next:'m9 5 7 7-7 7',close:'m6 6 12 12M6 18 18 6',check:'m4 12 5 5L20 6',
 table:'M3 5h18v14H3zM3 10h18M3 14.5h18M10 5v14',
 file:'M5 3h9l5 5v13H5zM14 3v5h5M9 12h6M9 16h5',
 copy:'M9 9h11v12H9zM5 15H3V3h11v2',
 save:'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',
 lock:'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2',
 warning:'M12 3 2 20h20zM12 9v4M12 16v.2',ask:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9 9a3 3 0 1 1 4 2.8q-1 .35-1 2M12 17v.1',
 aim:'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0ZM1 12h6M17 12h6M12 1v6M12 17v6',swap:'M4 7h15l-4-4M20 17H5l4 4',
 right:'M4 12h15m-6-6 6 6-6 6',up:'m5 15 7-7 7 7',link:'M9 14.5 15 9M7 9l-3 3a5 5 0 1 0 7 7l3-3M17 15l3-3a5 5 0 1 0-7-7l-3 3'
};
const icon=k=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
const esc=v=>String(v??'').replace(/[&<>"']/g,q=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[q]));
const short=(s,n=18)=>[...String(s)].length>n?[...String(s)].slice(0,n-1).join('')+'…':String(s);
const raw=v=>v===''||v==null?null:Number(String(v).replace('%',''));
const colors=['#05796b','#7164b5'],warn='#ba461e',good='#145a4c';
const cut=(s,w,fs)=>{
 const o=[...String(s)];let cost=0;
 for(let i=0;i<o.length;i++){
   cost+=/[\u3400-\u9fff\uFF00-\uFFEF]/.test(o[i])?fs:fs*.62;
   if(cost>w)return o.slice(0,Math.max(1,i-1)).join('')+'…';
 }
 return o.join('');
};
function makeScale(V,bar=false){
 let min=Infinity,max=-Infinity;
 for(const r of V.items)for(const k of [r.a,r.b])if(k!==''){const x=raw(k);min=Math.min(x,min);max=Math.max(x,max);}
 if(min===Infinity){min=0;max=1}
 if(bar){min=Math.min(min,0);max=Math.max(max,0);}
 let span=max-min,zero=min===max;
 if(!span){span=Math.abs(max)*.1||1;max+=span/2;min-=span/2;}
 const p=10**Math.floor(Math.log10(span/4)),ratio=(span/4)/p;
 const step=(ratio<=1?1:ratio<=2?2:ratio<=2.5?2.5:ratio<=4?4:ratio<=5?5:10)*p;
 const lo=Math.floor(min/step+1e-9)*step,hi=Math.ceil(max/step-1e-9)*step;
 const ticks=[];
 for(let j=0;j<10&&lo+j*step<hi+step*.1;j++){
   const value=Number((lo+j*step).toPrecision(13));
   let label=Math.abs(value)<step*.0001?'0':(Math.abs(value)>=1e7||Math.abs(value)<1e-4?value.toExponential(2):String(value));
   ticks.push({value,label:label+V.unit});
 }
 const fragile=V.items.some(v=>v.sign!==0&&v.sign!==null&&raw(v.a)===raw(v.b))||!(hi>lo)||new Set(ticks.map(t=>t.label)).size!==ticks.length;
 return {ticks,lo,hi:hi>lo?hi:lo+1,step,fragile};
}
function drawing(data,V,sel,hot,w,h,opts={}){
 const tiny=w<500,fs=opts.fs||(tiny?11:12.7),bar=data.kind==='bar'&&V.size<=42;
 const scale=makeScale(V,bar),left=opts.left??Math.min(w*.29,Math.max(...scale.ticks.map(t=>t.label.length))*fs*.59+11);
 const top=opts.top??(tiny?28:32),bottom=h-(opts.bottom||30),right=w-(tiny?12:18);
 const N=V.size,step=(right-left)/(bar?N:Math.max(1,N-1));
 const xs=j=>N===1?(left+right)/2:left+step*(j+(bar?.5:0));
 const ys=v=>top+(scale.hi-v)/(scale.hi-scale.lo)*(bottom-top);
 const f=v=>Math.round(v*100)/100;
 const text=(x,y,t,c='#657773',anchor='middle',size=fs,wt=450)=>'<text x="'+f(x)+'" y="'+f(y)+'" text-anchor="'+anchor+'" font-size="'+size+'" font-weight="'+wt+'" fill="'+c+'">'+esc(t)+'</text>';
 const rect=(x,y,w,h,fill,r=0)=>'<rect x="'+f(x)+'" y="'+f(y)+'" width="'+f(w)+'" height="'+f(h)+'" rx="'+r+'" fill="'+fill+'"/>';
 const circle=(x,y,r,c,line='',b=1)=>'<circle cx="'+f(x)+'" cy="'+f(y)+'" r="'+r+'" fill="'+c+'" '+(line?'stroke="'+line+'" stroke-width="'+b+'"':'')+'/>';
 const line=(x,y,X,Y,c,s=1,d='')=>'<path d="M'+[f(x),f(y)].join(' ')+'L'+[f(X),f(Y)].join(' ')+'" fill="none" stroke="'+c+'" stroke-width="'+s+'" '+(d?'stroke-dasharray="'+d+'"':'')+'/>';
 const sp=Math.max(tiny?16:24,Math.min(step*(bar?.91:1.12),bar?140:42));
 const x=xs(sel),alert=hot.has(sel),tone=alert?warn:good;
 let out='<g font-family="Segoe UI, Microsoft YaHei, PingFang SC, sans-serif">';
 if(scale.fragile){
   return {svg:text(w/2,h/2,'差异小于绘图精度，请查看原值。','#704523'),pick:()=>sel,fragile:true};
 }
 out+=rect(x-sp/2,top-7,sp,bottom-top+14,alert?'#fff1e7':'#ecf5f1',6);
 for(const tick of scale.ticks){
  const y=ys(tick.value);
  out+=line(left,y,right,y,Math.abs(tick.value)<1e-20||y===bottom?'#cddad3':'#e0e7e2',1,y===bottom?'':'3 3')+text(left-9,y+fs*.34,tick.label,'#677975','end');
 }
 const numeric=V.items.every((e,i)=>e.key===String(i+1)),minspace=(numeric?fs*2.45:fs*5.25);
 const slots=Math.max(2,Math.floor((right-left)/minspace)+1);
 let stride=Math.max(1,Math.ceil(N/slots));if(numeric&&N>14&&stride>1&&stride<5)stride=5;
 const labels=[];
 for(let j=0;j<N;j++){
   if(N<=slots||j===0||j===N-1||((j+(numeric?1:0))%stride===0&&xs(j)-left>=minspace*.65&&right-xs(j)>=minspace*.65))labels.push(j);
 }
 for(const j of labels){
   const xx=xs(j);
   const anchor=bar||N===1?'middle':j===0?'start':j===N-1?'end':'middle';
   out+=text(xx,bottom+fs+10,cut(V.items[j].key,bar?step-3:Math.max(minspace,stride*step-4),fs),j===sel?tone:'#697b76',anchor,fs,j===sel?650:450);
 }
 if(!bar)out+=line(x,top-4,x,bottom+5,alert?'#d57753':'#70ad9a',1.15,'4 3');
 const dots=[];
 for(const k of [1,0]){
  const key=k===0?'a':'b',color=colors[k];
  let path='',empty=true,min,max,bucket=-1,indices=[];
  if(!bar&&N>w*1.7){
    const flush=()=>{if(min!=null)indices.push(...[...new Set([min,max])].sort((a,b)=>a-b));};
    for(let i=0;i<N;i++){
     const j=Math.floor(xs(i)),v=raw(V.items[i][key]);
     if(v===null){flush();min=max=null;bucket=-1;indices.push(i);continue;}
     if(j!==bucket){flush();min=max=i;bucket=j;}
     if(v<raw(V.items[min][key]))min=i;if(v>raw(V.items[max][key]))max=i;
    }
    flush();
  }else indices=V.items.map(r=>r.i);
  for(const j of indices){
   const xj=xs(j),v=raw(V.items[j][key]);if(v===null){empty=true;continue}
   const y=ys(v);
   if(bar){
    const bw=Math.min(step*.32,44),gap=Math.min(4,bw*.2);
    out+=rect(xj+(k?gap/2:-bw-gap/2),Math.min(y,ys(0)),bw,Math.abs(y-ys(0)),color,Math.min(3,bw/2));
   }else{
    path+=(empty?'M':'L')+f(xj)+' '+f(y);empty=false;
    if(j!==sel&&(step>=7||N===1||(!V.items[j-1]?.[key]&&!V.items[j+1]?.[key]))){
     const rad=step>=13?2.7:1.75;
     dots.push(k?rect(xj-rad,y-rad,rad*2,rad*2,color,1):circle(xj,y,rad,color));
    }
   }
  }
  if(path)out+='<path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="'+(opts.stroke||(tiny?1.9:2.3))+'" stroke-linecap="round" stroke-linejoin="round"/>';
 }
 out+=dots.join('');
 if(!bar){
   const a=raw(V.items[sel].a),b=raw(V.items[sel].b);
   if(a!=null&&b!=null&&Math.abs(ys(a)-ys(b))<10){
     const center=(ys(a)+ys(b))/2;
     out+=circle(x,center,10,'none',tone,1.55);
     out+=circle(x,ys(b),4.2,colors[1],'white',1.4)+circle(x,ys(a),4.2,colors[0],'white',1.4);
   }else{
     if(a!=null)out+=circle(x,ys(a),5,colors[0],'white',2);
     if(b!=null)out+=circle(x,ys(b),5,colors[1],'white',2);
   }
 }
 const memo=V.items[sel],cap=cut(numeric?'第 '+(sel+1)+' '+(data.unit||'项'):memo.key,Math.min(w*.53,160),fs);
 const tw=Math.max(52,[...cap].reduce((u,c)=>u+(/[\u3400-\u9fff]/.test(c)?fs:.59*fs),0)+18);
 const tx=Math.min(w-tw/2-2,Math.max(2+tw/2,x)),ty=top-(tiny?19:20);
 out+=rect(tx-tw/2,ty-fs*.87,tw,fs*1.78,tone,fs*.48)+text(tx,ty+fs*.37,cap,'white','middle',fs,650);
 if(hot.size&&hot.size<=100)for(const q of hot)if(q!==sel)out+=circle(xs(q),bottom+5,2.8,warn,'white',1);
 return {svg:out+'</g>',pick:px=>N===1?0:Math.max(0,Math.min(N-1,Math.round((px-left)/step-(bar?.5:0)))),fragile:false};
}
function little(d){
 const E=G.ChartCheck.calculate(d.rows),m=makeScale(E,d.kind==='bar');
 const xx=i=>4+i*74/(d.rows.length-1),y=v=>43-(raw(v)-m.lo)/(m.hi-m.lo)*34;
 let out='<svg class="preview" viewBox="0 0 82 48" aria-hidden="true">';
 for(let j=0;j<2;j++){
  const set=d.rows.map((r,i)=>[xx(i),y(j?r.b:r.a)]);
  if(d.kind==='bar')out+=set.map(([x,v],i)=>'<rect x="'+(4+i*20+j*8)+'" y="'+v+'" height="'+(43-v)+'" width="6" rx="1" fill="'+colors[j]+'"/>').join('');
  else out+='<polyline fill="none" points="'+set.map(v=>v.join(',')).join(' ')+'" stroke="'+colors[j]+'" stroke-width="1.4" stroke-linejoin="round"/>';
 }
 return out+'</svg>';
}
G.Drawing={esc,icon,short,cut,raw,drawing,makeScale,little};
})(globalThis);
