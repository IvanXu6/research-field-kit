'use strict';
const PaperDraw=(()=>{
 const ink='#302622',copper='#a24c27',slate='#715f52',line='#c7bcaa';
 const esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
 const num=x=>Math.round(x*10000)/10000;
 const path=p=>'M'+p.map(v=>v.map(num).join(' ')).join('L')+'Z';
 const base='xmlns="http://www.w3.org/2000/svg" font-family="Microsoft YaHei,PingFang SC,Noto Sans SC,sans-serif"';
 function txt(x,y,s,size=3.2,fill=ink,anchor='start',more=''){
  return '<text x="'+num(x)+'" y="'+num(y)+'" font-size="'+size+'" fill="'+fill+'" text-anchor="'+anchor+'" '+more+'>'+esc(s)+'</text>';
 }
 function stroke(d,c=ink,width=.25,more=''){
  return '<path d="'+d+'" stroke="'+c+'" stroke-width="'+width+'" stroke-linejoin="round" fill="none" '+more+'/>';
 }
 function dot(x,y,r,c=copper){
  return '<circle cx="'+num(x)+'" cy="'+num(y)+'" r="'+r+'" fill="'+c+'"/>';
 }

 // Every SVG shares the same cut geometry.
 function render(model){
  const m=model.spec,H=m.height,t=m.slot;
  let s='<svg '+base+' width="210mm" height="297mm" viewBox="0 0 210 297" role="img" aria-label="十字插片纸样">'+
   '<rect width="210" height="297" fill="white"/>';
  s+=stroke('M12 16Q17 16 17 11Q17 16 22 16Q17 16 17 21Q17 16 12 16M12 16H22M17 11V21',copper,.33);
  s+=txt(25,18,m.title,5.9,ink,'start','font-weight="600"')+txt(198,18,'A4   /   100%     ·     '+H+' mm',3.6,slate,'end');
  s+=stroke('M12 24H198',line,.22);
  s+=txt(12,30.1,t?'实线剪外沿，棕色双线间挖空。先用边角料试缝宽。':'实线剪外沿，棕色虚线只剪一刀，到圆点为止。',3.32);
  s+=stroke('M148 30H198M148 28V31.5M198 28V31.5',ink,.3);
  s+=txt(173,27.6,'校准线 50 mm',2.65,slate,'middle');
  for(const k of [0,1]){
   const top=82+k*103-H/2,x=118;
   const center=top+H/2,mouth=top+(k?0:H),r=t/2;
   const toPage=([u,v])=>[x+u,top+H-v];
   const label=k?'B':'A';
   s+=txt(12,top+9,label,9,copper,'start','font-family="Georgia,serif"');
   s+=txt(12,top+18,m.pieces[k].name,3.6,ink,'start','font-weight="600"');
   s+=stroke('M12 '+(top+22)+'H38',line);
   s+=txt(12,top+29,k?'从顶端往下剪':'从底边往上剪',3.2);
   s+=txt(12,top+35,'缝长 '+num(H/2)+' mm',3,slate);
   s+=txt(12,top+41,t?'缝宽 '+num(t)+' mm':'只剪一刀',3,slate);
   s+='<g id="piece-'+label+'">';
   if(m.grid){
    const a=Math.ceil(H/5);
    for(let i=0;i<=a;i++){
      const y=num(top+Math.min(i*5,H));
      if(i*5<=H)s+=stroke('M43 '+y+'H193',i%5?'#ddd6c9':'#c6b8a1',.14);
    }
    for(let i=-15;i<=15;i++)s+=stroke('M'+(x+5*i)+' '+top+'V'+num(top+H),i%5?'#ddd6c9':'#c6b8a1',.14);
   }
   const outline=model.cuts[k].map(toPage);
   // Stroke the cut boundary itself. No bridge is drawn across a slot mouth.
   s+=stroke(path(outline),ink,.22,'id="boundary-'+label+'"');
   if(t){
      const d='M'+num(x-r)+' '+num(mouth)+'V'+num(center)+'H'+num(x+r)+'V'+num(mouth);
      s+=stroke(d,copper,.22,'id="slit-'+label+'"');
   }else{
      s+=stroke('M'+x+' '+num(mouth)+'V'+num(center),copper,.32,'stroke-dasharray="1.25 .85" id="slit-'+label+'"')+
         dot(x,center,.65);
   }
   s+=stroke('M'+(x-1.6)+' '+(mouth+(k?-2.1:2.1))+'L'+x+' '+mouth+'L'+(x+1.6)+' '+(mouth+(k?-2.1:2.1)),copper,.29);
   s+='</g>';
   if(!k)s+=stroke('M12 133.5H198',line,.2,'stroke-dasharray="1 1"');
  }
  s+=stroke('M12 238H198',line,.25);
  s+=txt(12,246,'01   先量一量',4,copper,'start','font-weight="600"');
  s+=txt(12,254,'右上校准线应为 50 毫米。',3.4);
  s+=txt(12,261,m.grid?'每格 5 毫米，也可以照格临摹。':'打印选实际大小，关闭适合页面。',3.4);
  s+=txt(91,246,'02   插起来',4,copper,'start','font-weight="600"');
  s+=txt(91,254,'B 竖在下方，A 从上面插入。',3.4);
  s+=txt(91,261,'两片交成直角，底边对齐。',3.4);
  s+=stroke('M180 246L193 259M193 246L180 259',copper,.65);
  s+=txt(186.5,265,'俯视',2.7,slate,'middle');
  s+=stroke('M12 272H198',line,.22);
  s+=txt(12,280,model.margin<3?'底脚较窄或重心偏移，装好后用胶带固定在硬纸板上。':'纸面翘曲或插口晃动时，用短胶带固定两片底边。',3.4);
  s+=txt(198,280,'借光   /   纸样',3.2,slate,'end');
  return s+'</svg>';
 }
 return {render,esc,path};
})();
if(typeof module!=='undefined')module.exports=PaperDraw;
