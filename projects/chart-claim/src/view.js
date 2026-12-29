/* One local document in memory. Source data and sentence edits are independent. */
(function(G){
'use strict';
const $=s=>document.getElementById(s),{esc:E,icon:I,short}=Drawing,R=Reason,W=Words,A=ChartCheck;
const model=G.TEXT_SCOPE,demos=G.CASES;
let source,m,focus=0,mid=-1,origin='',userFile=null,grab,selected=-1,token=0;
const hist=[];
const compact=t=>t.trim().replace(/\s+/g,' ');
const openLink=(s,t)=>'<a href="'+E(s)+'" target="_blank" rel="noopener noreferrer">'+E(t)+' ↗</a>';
function icons(el=document){
 el.querySelectorAll('[data-icon],[data-after]').forEach(b=>{
    if(b.querySelector(':scope > svg.ico'))return;
    const k=b.dataset.icon||b.dataset.after;
    b.insertAdjacentHTML(b.dataset.icon?'afterbegin':'beforeend',I(k));
 });
}
function show(name,html,foot='',wide=false){
 token++;
 const popup=$('popup');popup.classList.toggle('roomy',wide);
 $('popTitle').textContent=name;
 $('dialogBody').innerHTML=html;$('dialogFoot').innerHTML=foot;
 icons(popup);$('dialogBody').scrollTop=0;
 if(!popup.open)popup.showModal();
 $('close').focus({preventScroll:true});
 return token;
}
function close(){token++;$('popup').close()}
function failure(msg,node='readErr'){
 const el=$(node);if(!el)return;
 el.textContent=msg;el.hidden=!msg;
 if(msg)el.scrollIntoView({block:'nearest'});
}
let timeout=0;
function toast(text){
 clearTimeout(timeout);$('toast').textContent=text;$('toast').hidden=false;
 timeout=setTimeout(()=>$('toast').hidden=true,3100);
}
function setSource(next,file=null,options={}){
 const nextM=R.compute(next,model);
 source=next;m=nextM;userFile=file;
 if(options.add){hist.push(options.add);if(hist.length>20)hist.shift();}
 if(!options.restore&&!options.add&&!options.same){origin=source.claim;hist.length=0;}
 selected=-1;mid=-1;focus=options.focus!=null?Math.min(options.focus,m.x.size-1):m.pin;
 render();
}
function snapshot(){return {claim:source.claim,better:source.better,metric:source.metric,mixed:source.mixed,unit:source.unit,scopeNoun:source.scopeNoun}}
function change(bits,msg,keep=false){
 try{
  const same=Object.keys(bits).every(k=>source[k]===bits[k]);
  setSource({...source,...bits},userFile,{add:same?null:snapshot(),focus:keep?focus:null,same:true});
  if($('popup').open)close();
  if(msg)toast(msg);
  if(!keep)window.scrollTo({top:0});
 }catch(e){if($('popup').open)failure(e.message);else toast(e.message)}
}
function jump(id){
 const item=demos.find(x=>x.id===id)||demos[0];
 setSource({...item},null);
 if($('popup').open)close();
 if(location.hash!=='#'+item.id)try{history.replaceState(null,'','#'+item.id)}catch{}
 window.scrollTo({top:0});
}
function fileStart(next,file){
 setSource(next,file);if($('popup').open)close();
 try{history.replaceState(null,'',location.href.split('#')[0])}catch{}
 window.scrollTo({top:0});
 toast(next.source+' · 已读取 '+m.x.size+' 行');
}
function render(){
 const {z,x,data:d}=m,changed=hist.length>0;
 $('state').innerHTML=[['fix',z.fix.length+' 处要改'],['ask',z.ask.length+' 处待确认'],['keep',changed?'改后成立':'原句成立']]
   .filter(([k])=>k==='keep'?!(z.ask.length||z.fix.length):z[k].length).map(([k,v])=>'<span class="badge '+k+'">'+v+'</span>').join(' ');
 $('caption').textContent=changed?'修改后的句子':d.id?'虚构示例':'你的句子';
 $('undo').hidden=!changed;
 $('sentence').className=z.raw.length>64?'long':'';
 $('sentence').innerHTML=z.checks.map((c,i)=>'<span class="phrase '+c.status+'" data-index="'+i+'" role="button" tabindex="0" aria-label="'+E(c.s+'，'+R.names[c.status]+'，查看依据')+'" title="'+E(m.reasons[i].criterion)+'">'+E(c.s)+'</span>'+E(c.end)).join('');
 for(const el of $('sentence').children){
   el.onclick=()=>choose(+el.dataset.index,true);
   el.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();el.click()}};
 }
 $('figuretitle').textContent=d.metric||'逐项比较';
 $('modes').innerHTML=(d.modes||[]).map((v,i)=>'<button aria-pressed="'+(i===d.which)+'" data-id="'+i+'">'+E(v)+'</button>').join('');
 for(const el of $('modes').children)el.onclick=()=>{
    const which=Number(el.dataset.id);if(which===d.which)return;
    setSource({...source,which},userFile,{same:true});$('modes').children[which].focus({preventScroll:true});
 };
 $('left').textContent=d.a;$('right').textContent=d.b;
 $('places').value=String(x.places);
 $('reopen').innerHTML=userFile?'<button id="switchChart" class="plain" data-icon="swap">重新选图或换列</button>':'';
 if(userFile)$('switchChart').onclick=()=>Importer.start(userFile,source);
 $('aboutSource').innerHTML=I('file')+E(short(d.source,32));
 $('aboutSource').title='来源与计算方式 · '+d.source;
 $('live').textContent=m.reasons.map(p=>p.title).join('，');
 renderReasons();draw();icons();
}
function renderReasons(){
 const {z,x,safe,reasons,data:d}=m;
 $('proof').innerHTML=reasons.map((r,i)=>{
  const c=z.checks[i];
  const back=c.mode==='any'&&c.ok?'定位一项':r.status==='fix'&&r.targets.length>1?'查看 '+r.targets.length+' 处例外':r.status==='ask'&&!c.scan?'确认含义':'';
  return '<button class="verdict" data-i="'+i+'" title="查看依据"><span class="mark '+r.status+'">'+I(({fix:'warning',keep:'check',ask:'ask'})[r.status])+'</span><span class="fact"><h3>'+E(r.title)+'</h3><p>'+E(r.body)+'</p>'+
    (back?'<span class="jump">'+E(back)+I('next')+'</span>':'')+'</span></button>';
 }).join('');
 $('proof').querySelectorAll('button').forEach(t=>t.onclick=()=>{
  const i=Number(t.dataset.i),r=reasons[i];
  if(r.status==='ask'&&!z.checks[i].scan){Importer.edit(i);return;}
  choose(i,true);
 });
 const modify=safe&&z.fix.length>0;
 let text='';
 if(safe){
   const label=modify?'建议这样写':hist.length?'复查通过':'可以保留';
   text='<div class="smallcap">'+label+'</div><p class="suggestion">'+z.checks.map(c=>(c.change?'<em>'+E(c.change)+'</em>':E(c.s))+E(c.end)).join('')+'</p>';
   if(x.hidden&&!z.fix.length)text+='<p class="note explain">'+x.hidden+' 处只在显示时相同。比较使用原值。</p>';
 }else{
  const q=z.ask[0];
  text='<div class="smallcap">下一步</div>';
  if(x.unknown)text+='<p class="note explain">在源表补齐 '+x.unknown+' 处缺测后，再次打开材料。空格没有当作 0。</p>';
  else if(q){
   text+='<p class="suggestion">先说明要比较哪一组数。</p><p class="note explain">'+
    E(q.ai.label!=='?'?'本机小模型建议先看“'+W.dict[q.ai.label]+'”。请按原意确认。':'可改写为逐项、平均或多数。只有确认过的分句才能合成整句。')+'</p>';
  }else text+='<p class="note explain">改句没有通过第二次核对。请把多个比较分成短句。</p>';
 }
 $('change').innerHTML=text;
 $('apply').hidden=safe&&!modify;
 $('apply').innerHTML=I(modify?'check':x.unknown?'open':'edit')+(modify?'采用改句':x.unknown?'更换数据':'确认含义');
 $('copy').hidden=!safe;$('copy').className=!modify&&safe?'solid grow':'pale';
 $('copy').innerHTML=I('copy')+(modify?'复制':'复制句子');
 $('copy').title=modify?'复制已复核的改句':'复制当前句子';
 $('save').innerHTML=I('save')+(!safe?'导出记录':'导出');
 $('save').title=safe?'带走改好的句子和图表依据':'保存未决记录';
}
function choose(i,withInfo=false){
 const r=m.reasons[i];
 selected=i;
 Array.from($('sentence').children).forEach((t,j)=>t.classList.toggle('hot',i===j));
 if(r.targets.length){focus=r.targets[0];draw();}
 if(withInfo)details(i);
}
function draw(){
 const el=$('plot'),w=el.clientWidth,h=el.clientHeight;
 if(!m||!w||!h)return;
 const {x,data:d,hot}=m;
 const v=x.items[focus];if(!v)return;
 const t=Drawing.drawing(d,x,focus,hot,w,h);
 grab=t.pick;
 el.innerHTML='<svg aria-hidden="true" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none">'+t.svg+'</svg>';
 el.setAttribute('aria-valuemax',x.size);el.setAttribute('aria-valuenow',focus+1);
 el.setAttribute('aria-valuetext',R.key(d,v)+'，'+R.eventText(d,x,focus));
 $('prev').disabled=focus===0;$('next').disabled=focus===x.size-1;
 const alert=hot.has(focus)?' hot':'';
 $('reading').innerHTML='<span>'+E(R.key(d,v))+'</span><strong class="sA">'+E(v.showA||'缺测')+'</strong><b class="compare'+alert+'">'+(v.collapsed?'≈':E(R.sign(v.sign)))+'</b><strong class="sB">'+E(v.showB||'缺测')+'</strong><span class="delta'+alert+'">'+E(v.collapsed?'':R.diff(x,v))+'</span>';
 const hints=[];
 if(v.collapsed)hints.push('显示时重合。多看几位，'+R.eventText(d,x,focus,false)+'。');
 else if(x.meanCollapsed&&!d.mixed)hints.push('两个均值显示相同，按原值相加后不同。可调整小数位。');
 if(t.fragile)hints.push('本页仍用原值计算。');
 if(d.kind==='bar'&&x.size>42)hints.push('条件较多，折线按表中顺序连接。');
 if(x.size>w*1.7)hints.push('长序列保留各像素区间的高低点。逐行结果见原值。');
 $('hint').textContent=hints.join(' ');
}
function select(i){
 const to=Math.max(0,Math.min(m.x.size-1,i));
 if(to!==focus){focus=to;draw();}
}
function locate(i){
 if($('popup').open)close();select(i);
 $('plot').focus({preventScroll:true});$('plot').scrollIntoView({block:'nearest'});
}
function details(i){
 const {x,data:d,z,reasons}=m,c=z.checks[i],r=reasons[i],u=c.scan;
 const target=r.targets.slice(0,50);
 let html='<div class="prose"><h3>'+E(c.s.trim())+'</h3><p><span class="badge '+r.status+'">'+r.name+'</span>　'+E(r.criterion)+'</p><p>'+E(r.body)+'</p>';
 if(u){
  if(['equal','mean'].includes(c.mode))html+='<p>两组各有 '+x.size+' 个值。'+(x.unknown?'缺值时不求均值。':'直接比较两组的和，再除以相同的数量作显示。')+'</p>'+
   (!x.unknown?'<p>'+E(d.a)+'　'+E(x.totalA+x.unit)+' ÷ '+x.size+' ≈ '+E(x.meanA)+'<br>'+E(d.b)+'　'+E(x.totalB+x.unit)+' ÷ '+x.size+' ≈ '+E(x.meanB)+'</p>':'');
  else html+='<p>共 '+x.size+' '+(d.unit||'项')+'，符合 '+u.wins+'，不符合 '+u.failures+'，缺测 '+u.unknown+'。两列有 '+u.tie+' 处相等，'+(c.strict?'严格比较时平手不算通过。':'这句话允许平手。')+'</p>';
  if(target.length){
    html+='<h3>'+(r.status==='ask'?'缺测':c.mode==='any'&&c.ok?'符合的记录':'未满足条件的记录')+(target.length<r.targets.length?'（前 50 条）':'')+'</h3><div class="stack">'+target.map(j=>'<button class="pick" data-event="'+j+'"><span class="fill"><b>'+E(R.key(d,x.items[j]))+'</b><small>'+E(R.eventText(d,x,j))+'</small></span>'+I('aim')+'</button>').join('')+'</div><br>';
  }
 }
 html+='<details><summary>小模型读到了什么</summary><p class="note">'+(c.ai.label==='?'?'没有给出候选。':'它建议先考虑“'+W.dict[c.ai.label]+'”。')+'命中 '+c.ai.n+' 个文本特征，前两类分数差 '+c.ai.gap+'。这是范围提示，不能作为真假的概率。判定使用明确的量词、方向和图中原值。</p></details></div>';
 show('这一句的依据',html,'<button class="pale" id="goRaw">查看原值</button><button id="goEdit" class="solid">编辑这句</button>');
 $('goRaw').onclick=()=>table();$('goEdit').onclick=()=>Importer.edit(i);
 $('dialogBody').querySelectorAll('[data-event]').forEach(b=>b.onclick=()=>locate(Number(b.dataset.event)));
}
function table(page=Math.floor(focus/100)){
 const {x,data:d}=m,end=Math.min(x.size,(page+1)*100),begin=page*100;
 let rows='';
 for(const v of x.items.slice(begin,end)){
  rows+='<tr'+(v.i===focus?' class="current"':'')+'><td><button class="plain" data-go="'+v.i+'">'+E(v.key)+'</button></td><td class="nowrap sA">'+E(v.a||'缺测')+'</td><td>'+E(R.sign(v.sign))+'</td><td class="nowrap sB">'+E(v.b||'缺测')+'</td><td class="nowrap">'+E(v.delta??'—')+'</td></tr>';
 }
 show('逐项原值','<p class="note">点条件回到图中。差值用左列减右列，'+(x.unit?'单位为百分点。':'沿用原来的单位。')+'</p><div class="tablewrap"><table><thead><tr><th>条件</th><th>'+E(d.a)+'</th><th></th><th>'+E(d.b)+'</th><th>差值</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    '<p class="note">'+(d.mixed?'指标不同，跳过均值。':x.unknown?'有缺测，未合并平均值。':'均值　'+E(R.meanText(d,x)))+'</p>',
   '<span class="note">'+(begin+1)+'–'+end+' / '+x.size+'</span><span class="fill"></span>'+(x.size>100?'<button class="pale" id="pgBack" '+(!page?'disabled':'')+'>上页</button><button class="pale" id="pgMore" '+(end===x.size?'disabled':'')+'>下页</button>':'')+'<button class="solid" id="back">回到图中</button>',true);
 if(x.size>100){$('pgBack').onclick=()=>table(page-1);$('pgMore').onclick=()=>table(page+1);}
 $('back').onclick=close;
 $('dialogBody').querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>locate(Number(b.dataset.go)));
 $('dialogBody').querySelector('tr.current')?.scrollIntoView({block:'center'});
}
function cite(){
 const {data:d,x}=m;
 
 const html='<div class="prose"><h3>'+E(d.source)+'</h3><p>'+E(d.note||'从你的材料读取选定的两列。')+'</p>'+

  (d.filename?'<p>'+E(d.filename)+'<br>'+E(d.trace?.location||d.source)+'</p>':'')+
  (d.trace?'<p>'+E(Importer.trace(d.trace))+'</p>':'')+
  (d.flags||[]).map(t=>'<p>'+E(t)+'</p>').join('')+
  '<p>本次用了 '+x.size+' 行，按图表顺序比较。'+(d.mixed?'各项分开看。':'两列各自做等权算术平均。')+'比较保留输入给出的十进制数，显示保留 '+x.places+' 位。四舍五入可能让两数看起来相等。</p>'+
  (d.id?'<p><a download href="samples/'+E(d.id)+'.csv">下载完整示例表 ↓</a></p>':'')+'</div>';
 show('数据从哪来',html,'<button class="pale" id="goRaw">查看原值</button><button id="back" class="solid">回到图中</button>');
 $('goRaw').onclick=()=>table();$('back').onclick=close;
}
function guide(){
 show('能查什么','<div class="prose"><h3>用两列数据，核对一句比较</h3><p>点右上角“打开材料”或拖入文件。第一页是练习数据，切换“前 5 项”和“全部 8 项”就能看到原句哪里需要改。</p><p>在 PowerPoint 里找到可编辑的折线图或分组柱形图，选择同页句子。Excel 或粘贴也可以。第一行写名称，每行对应一个条件。</p><p>例如“新版每次耗时都低于旧版，平均耗时也更低”。改成图例里的两个名字，再明确是每一次、平均、多数，还是具体次数。点击句子能看到怎么算。</p><h3>作者决定哪些行可以一起比</h3><p>检查两列是否同单位、行是否一一对应。先拿掉汇总行，平均值才不会重复计算。原表写的是“更好”，就告诉页面越大好还是越小好。</p><p>截图、因果、统计显著、效果幅度、跨图推理，以及自由段落，仍要自行核查。页面按限定句式工作，小模型只提议比较范围。接受改句前，请确认改写仍是你的本意。</p><p>使用原值判断。图上可点选、拖动或用左右键查看。点击每句看记录。复制和导出以核对后的句子为准，保留原文件。</p></div>',
  '<button class="plain quiet" id="lic">出处与许可</button><span class="fill"></span><button class="solid" id="tryData">打开材料</button>');
 $('lic').onclick=license;$('tryData').onclick=()=>Importer.start();
}
function license(){show('出处与许可',$('licenses').innerHTML)}
function pick(){
 show('选一个例子','<div class="stack">'+demos.map(c=>'<button class="pick" data-case="'+c.id+'" aria-current="'+(c.id===m.data.id)+'">'+Drawing.little(c)+'<span class="fill"><b>'+E(c.title)+'</b><small>'+E(c.source+' · '+c.short)+'</small></span>'+I('next')+'</button>').join('')+'</div>','<button class="pale" id="tryData" data-icon="open">打开自己的材料</button>');
 $('dialogBody').querySelectorAll('[data-case]').forEach(b=>b.onclick=()=>jump(b.dataset.case));$('tryData').onclick=()=>Importer.start();
}
function start(){
 icons();
 $('pickExample').onclick=pick;$('edit').onclick=()=>Importer.edit();$('bring').onclick=()=>Importer.start();
 $('help').onclick=guide;$('usage').onclick=guide;$('credits').onclick=license;$('close').onclick=close;$('raw').onclick=()=>table();
 $('popup').addEventListener('cancel',()=>{token++});
 $('aboutSource').onclick=cite;
 $('brand').onclick=e=>{e.preventDefault();jump('light')};
 $('undo').onclick=()=>{if(hist.length){const old=hist.pop();setSource({...source,...old},userFile,{restore:true,focus});toast('已还原上句');}};
 $('places').onchange=e=>setSource({...source,places:+e.target.value},userFile,{same:true,focus});
 $('apply').onclick=()=>m.safe?change({claim:m.answer},'已改好并逐句复查',true):m.x.unknown?Importer.start():Importer.edit(m.z.checks.findIndex(c=>c.why));
 $('save').onclick=()=>Outputs.menu();
 $('copy').onclick=async()=>{
   const text=m.answer;if(!text)return;
   try{await navigator.clipboard.writeText(text);toast('已复制核对后的句子');}
   catch{show('复制句子','<textarea readonly id="manualCopy" rows="4">'+E(text)+'</textarea><p class="note">浏览器未开放剪贴板。请用 Ctrl+C 或系统菜单复制。</p>');$('manualCopy').select();}
 };
 $('prev').onclick=()=>select(focus-1);$('next').onclick=()=>select(focus+1);
 const plot=$('plot');
 function point(e){if(grab)select(grab(e.clientX-plot.getBoundingClientRect().left))}
 plot.onpointerdown=e=>{if(e.button===0){plot.setPointerCapture(e.pointerId);point(e);}};
 plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))point(e)};
 plot.onkeydown=e=>{
  const dest={Home:0,End:m.x.size-1,ArrowLeft:focus-1,ArrowRight:focus+1,ArrowDown:focus-1,ArrowUp:focus+1,PageDown:focus+10,PageUp:focus-10}[e.key];
  if(dest!=null&&typeof dest==='number'){e.preventDefault();select(dest);}
 };
 new ResizeObserver(()=>draw()).observe(plot);
 addEventListener('hashchange',()=>jump(location.hash.slice(1)));
 addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();if(!$('popup').open)$('drop').hidden=false;}});
 addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true});
 addEventListener('drop',e=>{
   if(!e.dataTransfer?.files.length)return;e.preventDefault();$('drop').hidden=true;
   Importer.start(null,null,e.dataTransfer.files[0]);
 });
 jump(location.hash.slice(1));
}
G.UI={$,E,I,short,show,close,failure,toast,change,fileStart,icons,model,compact,
    active:()=>({m,source,userFile,focus,origin,token}),live:id=>id===token&&$('popup').open};
addEventListener('DOMContentLoaded',start);
})(globalThis);
