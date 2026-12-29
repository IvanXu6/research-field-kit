'use strict';
const engine=StationReview,plots=ReviewPlots,el=id=>document.getElementById(id);
let data,point,full=false,chosen='both',active='mix',external=null,loading=false;
const set=(name,text)=>el(name).textContent=text,round=x=>x.toFixed(3);
const press=(id,yes)=>el(id).setAttribute('aria-pressed',String(yes));
function status(message,bad=false){set('saved',message);el('saved').classList.toggle('error',bad);}
function paint(){
  if(!data||!point)return;
  plots.map(el('map'),data,point,full);
  plots.trace(el('trace'),data,point);
  if(data.summary.model)plots.curve(el('curve'),data.summary.model);
}
function update(){
  const {pair,summary:{paired,contrast,model}}=data;
  const v=point;
  press('tight',!full);press('full',full);
  press('both',chosen==='both');press('one',chosen==='one');press('modelPeak',chosen==='modelPeak');
  el('second').value=String(v.sec);el('delay').value=v.lag;
  set('delayMs',(v.ms>0?'+':'')+v.ms.toFixed(2)+' ms');
  set('readout','相关系数 '+round(v.r));
  const shape=v.r<-.5?'两条线的起伏方向相反。':v.r>.5?'两条线的起伏方向相同。':'比较两条线的起伏形状。';
  set('hint',shape+' 不平移时为 '+round(v.zero)+'。对齐会在 ±9.77 毫秒内寻找绝对相关最高的位置。');
  set('tp',round(paired.sec)+' s');
  set('tw',round(contrast.sec)+' s');
  set('bothText','平移 '+paired.ms.toFixed(2)+' ms 后，相关系数 '+round(paired.r));
  set('oneText',contrast.site+' · 约 '+Math.round(contrast.hz)+' Hz　两地强度 '+contrast.raw.toFixed(1)+' / '+contrast.other.toFixed(1));
  set('clock',pair.gps==null?'截取 '+round(v.start)+' – '+round(v.end)+' 秒':'中心 GPS '+(pair.gps+v.sec).toFixed(6));
  el('map').setAttribute('aria-valuenow',v.sec);
  el('map').setAttribute('aria-valuetext',round(v.sec)+' 秒');
  el('map').setAttribute('aria-valuemin',full?.125:12);
  el('map').setAttribute('aria-valuemax',full?31.875:20);
  const desc=chosen==='one'?'先比同一频带。第一项是突出的一台，第二项是另一台在附近的最大响应。':
    chosen==='both'?'试试「归零」再「对齐」。波形的方向相反时，相关系数接近 −1 也值得看。':
    chosen==='modelPeak'?'此时刻来自 193 窗平均。下方曲线另选附近一窗，观察移动 L1 对分数的影响。':
    '当前时刻由你选定。图上方是高频，下方是低频。亮点越明显，该频段的响应越突出。';
  set('why',active==='quiet'?'这段只有独立噪声，两种方法仍能各找到一个峰。排名本身不能证明有信号。':desc);
  el('modelPeak').hidden=el('modelbox').hidden=!model;
  if(model){
    set('tm',round(model.peakSec)+' s');set('modelText','193 窗平均 '+model.mean193.toFixed(3)+' · 搜索 8 至 24 秒');
    set('explainModel','导入的记录中，193 个相邻窗口的平均峰值为 '+model.mean193.toFixed(3)+'。单看 '+round(model.probeSec)+' 秒附近一窗，原得分 '+model.shifts[5].score.toFixed(3)+'，额外推迟 L1 约 20 毫秒后为 '+model.shifts[8].score.toFixed(3)+'。这些是原始分数，不代表发现概率。');
    set('curveLabel','单窗分数随 L1 额外时移（毫秒）变化 · 11 次推理');
  }
  set('meta',pair.fs+' Hz 输入　/　1024 Hz 分析　/　'+(pair.model?'含外部模型记录':'基础复查'));
  paint();
}
function jump(sec,button='',lag=null){
  point=engine.focus(data,sec,lag);
  if(point.sec<12||point.sec>20)full=true;
  chosen=button;update();
}
function jumpFrom(k){
  const s=data.summary;
  jump(k==='both'?s.paired.sec:k==='one'?s.contrast.sec:s.model.peakSec,k);
}
function move(seconds){
  const [low,high]=full?[.125,31.875]:[12,20];
  jump(Math.max(low,Math.min(high,seconds)),'',0);
}
function download(name,text,type){
  const url=URL.createObjectURL(new Blob([text],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
async function change(mode,reader){
  if(loading)return;
  loading=true;
  el('busy').hidden=false;el('analyze').disabled=el('source').disabled=true;
  el('workspace').inert=true;
  set('error','');set('analyze','正在计算…');
  try{
    await new Promise(resolve=>setTimeout(resolve,35));
    const pair=await reader(),next=engine.scan(pair);
    if(mode==='file'){
      external=next;
      if(!el('source').querySelector('[value="file"]'))el('source').add(new Option('我的文件','file'));
      el('source').querySelector('[value="file"]').textContent=pair.model?'我的文件 · Aframe 记录':'我的文件 · 双台 CSV';
    }
    activate(mode,next);
  }catch(e){
    el('source').value=active;
    if(el('load').open)set('error',e.message);
    else status(e.message,true);
  }finally{
    el('busy').hidden=true;
    el('workspace').inert=false;
    el('analyze').disabled=el('source').disabled=false;
    set('analyze','计算两个回看点');
    loading=false;
  }
}
function activate(mode,next){
  data=next;full=false;active=mode;
  el('source').value=mode;
  if(el('load').open)el('load').close();
  el('note').value='';
  set('lead',mode==='quiet'?'两台都只有独立噪声，为什么仍然有两个回看点？':
     mode==='file'?'已载入双台数据。选回看点，核对原始波形和两台的相对时刻。':
     '从 32 秒里找出值得重看的瞬间。选一个时间点，再平移第二台的波形。');
  status('记录含备注和数值。CSV 保留原始的 0.25 秒。');jumpFrom('both');
}
const notes=new Map();
function swap(mode){
  notes.set(active,el('note').value);
  const restore=()=>{el('note').value=notes.get(active)||'';};
  if(mode==='file'&&external){activate(mode,external);restore();}
  else change(mode,()=>engine.example({mode})).then(restore);
}
el('source').onchange=e=>swap(e.target.value);
el('open').onclick=()=>{set('error','');el('load').showModal();};
el('info').onclick=()=>el('help').showModal();
document.querySelectorAll('.close').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close());
el('data').onchange=()=>{
  const name=el('data').files[0]?.name||'';
  el('csvSettings').hidden=/\.json$/i.test(name);set('error','');
};
el('analyze').onclick=()=>{
  const file=el('data').files[0];
  if(!file)return set('error','请先选择一个文件。');
  if(file.size>engine.maxBytes)return set('error','文件超过 32 MiB，请先截取需要的 32 秒。');
  const gps=el('gps').value.trim(),rate=Number(el('hz').value);
  if(!el('csvSettings').hidden&&(!el('gps').validity.valid||gps&&!Number.isFinite(+gps)))return set('error','请检查 GPS 秒。');
  if(active==='file'&&el('note').value&&!confirm('打开新文件会清除当前文件的备注。继续吗？'))return;
  const previous=active;
  change('file',async()=>{
    const s=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if(!/\.json$/i.test(file.name)&&s.trim().startsWith('{'))throw Error('模型记录请使用 .json 后缀。');
    const pair=engine.source(s,/\.json$/i.test(file.name)?{}:{gps:gps?+gps:null,rate});
    notes.set(previous,el('note').value);notes.delete('file');
    return pair;
  });
};
el('example').onclick=()=>download('example-2048.csv',engine.encode(engine.example()),'text/csv');
for(const id of ['both','one','modelPeak'])el(id).onclick=()=>jumpFrom(id);
el('full').onclick=()=>{full=true;update();};
el('tight').onclick=()=>{full=false;if(point.sec<12||point.sec>20)jumpFrom('both');else update();};
el('map').onclick=e=>move(plots.timeAt(e.currentTarget,e.clientX,full));
el('map').onkeydown=e=>{
  if(!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  e.preventDefault();
  const delta=(e.shiftKey?1:1/64)*(['ArrowRight','ArrowUp'].includes(e.key)?1:-1);
  move(e.key==='Home'?0:e.key==='End'?32:point.sec+delta);
};
el('delay').oninput=e=>jump(point.sec,chosen,Number(e.target.value));
el('reset').onclick=()=>jump(point.sec,chosen,0);
el('align').onclick=()=>jump(point.sec,chosen);
el('seek').onclick=()=>{
  try{jump(el('second').valueAsNumber,'',0);status('已定位到 '+round(point.sec)+' 秒。');}
  catch(e){status(e.message,true);}
};
el('second').onkeydown=e=>{if(e.key==='Enter')el('seek').click();};
el('json').onclick=()=>{
  const payload=engine.report(data,point,el('note').value);
  download('review-'+round(point.sec)+'.json',JSON.stringify(payload,null,2)+'\n','application/json');
  status('已请求下载记录。重看波形时请保留原文件。');
};
el('clip').onclick=()=>{
  download('raw-'+round(point.sec)+'.csv',engine.clip(data,point),'text/csv');
  status('已请求下载两列原始值和相对秒。未对波形做平移。');
};
new ResizeObserver(()=>paint()).observe(el('map'));
change('mix',()=>engine.example());
