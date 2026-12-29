/* All examples and tidal values here are invented for demonstration. */
(function(root){
const join=(...parts)=>parts.join('\n\n')+'\n';
const before='黑脸琵鹭退潮时在泥滩找食物。',after='太阳升高后，鸟群飞回红树林休息。';
const image='![清晨潮位与鸟群观测](旧图/潮位记录.png)';
const a='潮水退去，黑面勺嘴在滩涂上觅食。',b='日头渐高，这些水鸟便返回红树丛歇脚。';
const weather=['## 记录天气','上午无降雨，能见度很好。','海风从西北方向吹来。'];
const first=join('## 调查',before,image,after,...weather);
const list=[
 {title:'两句话都改了',hint:'新稿换了说法，也调换了小节。',old:first,now:join(...weather,'## 栖息地',a,b),semantic:true,picture:true},
 {title:'同一段出现两次',hint:'相同内容出现在第 3 行与第 9 行。要自己选一次。',old:first,now:join('## 上午',before,after,'## 傍晚',before,after),picture:true},
 {title:'图已换了名字',hint:'新稿同一处已经有另一条路径。',old:first,now:join('## 窗外',before,'![潮汐图](assets/潮汐.png)',after)},
 {title:'计划取消了',hint:'句子依然相似，意思已经变了。',old:join('## 清晨','观鸟队将在退潮时前往北滩记录鸟群。',image,'返回时沿海堤绕回观鸟屋。'),now:join('## 清晨','观鸟队原本将在退潮时前往北滩记录鸟群，但活动取消了。','返回时无需沿海堤绕回观鸟屋。'),picture:true},
 {title:'两张图分开处理',hint:'新稿把两节交换了顺序。',old:join('## 调查',before,image,after,'## 行程','上午从观鸟屋出发，沿海堤往东走。','![[随手画的地图.png|360]]','天黑前从原路回去。'),now:join('## 步行路线','上午从观鸟屋出发，沿着海堤往东走。','天黑前从原路回去。','## 清晨',before+after),picture:true},
 {title:'图片引用还在',hint:'可以给现有的一行换图，不需要再插入一张。',old:first,now:join('## 调查',before,image,after)}
];
if(!root.WITH_BGE)list.unshift({title:'整节移到后面',hint:'新稿更换标题，前后句还在。',old:first,now:join(...weather,'## 栖息地',before,after),picture:true});
for(const x of list){x.oldName='海湾手记 · 初稿.md';x.newName='海湾手记.md';}
async function art(){
  const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=622;
  const c=canvas.getContext('2d'); c.scale(2,2);
  const text=(s,x,y,sz,color,weight=500,face='Microsoft YaHei, system-ui')=>{
    c.fillStyle=color;c.font=weight+' '+sz+'px '+face;c.fillText(s,x,y);
  };
  const line=(x,y,xx,yy,col,w=1)=>{
    c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.stroke();
  };
  const dot=(x,y,r,fill)=>{c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=fill;c.fill();};
  const ink='#153d3d',paper='#f5f1df',warm='#f5af73';
  c.fillStyle=ink;c.fillRect(0,0,640,311);
  const gradient=c.createLinearGradient(0,0,0,310);
  gradient.addColorStop(0,'#244f4a');gradient.addColorStop(1,'#113b3f');
  c.fillStyle=gradient;c.fillRect(0,0,640,311);
  for(let j=0;j<20;j++){
    const x=480+j*9;
    c.strokeStyle='rgba(163,202,173,.13)';c.lineWidth=1;c.beginPath();c.moveTo(x,-6);
    c.bezierCurveTo(x-68,42,x+23,102,x-5,132);c.bezierCurveTo(x-35,166,x+25,190,x+11,252);c.stroke();
  }
  text('清晨潮位与鸟群观测',32,48,24,paper,600);
  text('海湾北滩    /    示例记录',34,75,15,'#acd1be');
  dot(565,62,30,'#f2bc7b');
  function bird(x,y,k,rot){
    c.save();c.translate(x,y);c.scale(k,k);c.rotate(rot);
    const v=new Path2D('M -32 2 Q -12 -11 0 5 Q 10 -6 28 0 Q 7 -1 0 11 Q -11 -5 -32 2');
    c.fillStyle=paper;c.fill(v);c.restore();
  }
  bird(478,58,.84,-.14);bird(522,85,.55,.18);bird(439,89,.46,-.05);
  const curve='M 36 117 C 129 125 197 177 262 201 S 379 246 456 223 S 535 179 606 152';
  for(const y of [126,178,230]){
    c.setLineDash([3,5]);line(36,y,605,y,'rgba(216,236,210,.26)');c.setLineDash([]);
  }
  const area=new Path2D(curve+' L 606 253 L 36 253 Z');
  const fill=c.createLinearGradient(0,110,0,253);fill.addColorStop(0,'#58a28b');fill.addColorStop(1,'#235d5c');c.fillStyle=fill;c.fill(area);
  c.strokeStyle='#aeebc9';c.lineWidth=3;c.stroke(new Path2D(curve));
  const marks=[[212,180,'滩涂觅食'],[457,223,'鸟群离开']];
  for(const [x,y,label] of marks){
    line(x,y-32,x,y-5,warm,1.6);dot(x,y,7,ink);dot(x,y,4,warm);
    text(label,x-32,y-42,16,'#ffd3a3',600);
  }
  for(let i=0;i<5;i++)text('0'+(5+i)+':00',34+i*106,283,15,'#c2dece',500,'Consolas, monospace');
  text('10:00',565,283,15,'#c2dece',500,'Consolas, monospace');
  const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
  return new File([blob],'北滩清晨.png',{type:'image/png'});
}
root.Demos={list,art};
})(globalThis);
