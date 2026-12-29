/* One job per tab, held in memory. Only explicit file export persists user data. */
'use strict';
const E=SpectralDesk, C=Optics, D=DeskExamples;
const $=(q,root=document)=>root.querySelector(q), $$=(q,root=document)=>[...root.querySelectorAll(q)];
const safe=s=>String(s).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const icon=k=>`<svg aria-hidden="true"><use href="#${k}"/></svg>`;
const fixed=(x,d=2)=>Number.isFinite(x)?x.toFixed(d):'—';
const small=(n,d=2)=>n>0&&n<10**(-d)?'＜'+(10**(-d)).toFixed(d):fixed(n,d);
const fields={compare:['lamps','materials'],measure:['lamps','calibration','rgb','spots','reading','gray'],gray:['gray']};
const titles={compare:'按样品选灯',measure:'只量一处',gray:'检查灰阶'};
let task='compare',jobs={},noteTimer;
const state=()=>jobs[task],report=()=>state().report,job=()=>state().job;
const lightName=(r,i)=>safe(r.candidates[i]?.id??'并列');
const stepName=(r,i)=>r.blocked?'暂不选灯':lightName(r,i);
function create(raw,dirty=false){
  const job=E.parse(raw),report=E.run(job);
  return {job,report,dirty,point:0,light:report.choice??0,split:50};
}
function demo(task) {
  const tables={};
  for(const k of fields[task])if(task!=='measure'||!['gray','reading'].includes(k))tables[k]=D[k];
  return create({format:E.format,task,synthetic:true,tables});
}
function isDemo(key){
  return job().synthetic&&job().tables[key]?.replaceAll('\r\n','\n')===D[key];
}
function setupTable(to){
  task=to;
  $('#save').disabled=true;
  $$('[data-tab]').forEach(t=>t.setAttribute('aria-pressed',t.dataset.tab===to));
  $('#intro').innerHTML=`<div>
    <div class="overline"><span class="dot"></span> ${titles[to]} · CIE 1931 2°</div>
    <h1>先载入<em>标准观察者表</em></h1>
    <p>这张表把不同波长的光换算成颜色。检查灰阶可以直接开始。</p>
    </div><div class="actionRow"><button id="grayNow">先检查灰阶 ${icon('right')}</button></div>`;
  $('#desk').innerHTML=`<section class="setupPane">
    <div><h2>已备好 CSV</h2>
    <p>选择 CIE 发布的 <code>${CIEObserver.filename}</code> 原文件。只在当前页面使用。</p>
    <input id="observerFile" type="file" accept=".csv" hidden>
    <button class="primary" id="pickObserver">${icon('open')} 载入标准表 · Load CSV</button>
    <p id="setupError" role="alert"></p></div>
    <div><h2>还没有标准表</h2>
    <p>在项目目录执行以下命令一次，从 CIE 下载并校验。以后打开 <b>ready.html</b> 即可离线选灯。</p>
    <code>node scripts/prepare.cjs --download</code>
    <p>来源及手动下载见 reference/NOTICE.md</p></div>
    </section>`;
  $('#grayNow').onclick=()=>loadTab('gray');
  const fileInput=$('#observerFile'),pick=$('#pickObserver'),error=$('#setupError');
  pick.onclick=()=>fileInput.click();
  fileInput.onchange=async()=>{
    const file=fileInput.files[0];
    if(!file)return;
    pick.disabled=true;error.textContent='';
    try{
      if(file.size>131072)throw Error('文件大小不符。请选择 CIE 原始 CSV。');
      await CIEObserver.load(await file.arrayBuffer());
      if(fileInput.isConnected)loadTab(to);
      notify('CIE 标准表已通过校验。');
    }catch(e){error.textContent=e.message}
    finally{fileInput.value='';pick.disabled=false}
  };
  window.scrollTo(0,0);
}
function loadTab(to){
  if(to!=='gray'&&!CIEObserver.ready())return setupTable(to);
  $('#save').disabled=false;
  jobs[to]??=demo(to);
  task=to;
  render();
  window.scrollTo(0,0);
}
function popup(title,html,wide=false){
  $('#popupTitle').textContent=title;
  $('#inside').innerHTML=html;
  $('#popup').classList.toggle('wide',wide);
  if(!$('#popup').open)$('#popup').showModal();
  $('#popup').scrollTop=0;
}
function closeBox(){$('#popup').close()}
function notify(s){
  const t=$('#notice');t.textContent=s;t.hidden=false;
  clearTimeout(noteTimer);noteTimer=setTimeout(()=>t.hidden=true,2100);
}
function fail(e){popup('没有替换当前工作',`<p>${safe(e.message||e)}</p><button id="dismiss" class="primary">回到工作台</button>`);$('#dismiss').onclick=closeBox}
function replaceCurrent(next,action='覆盖'){
  if(!jobs[next.job.task]?.dirty||confirm(titles[next.job.task]+'还有没导出的改动。确定'+action+'这份工作单？')){
    jobs[next.job.task]=next;closeBox();loadTab(next.job.task);return true;
  }
  return false;
}
function render(){
  const j=job(),r=report();
  $$('[data-tab]').forEach(t=>t.setAttribute('aria-pressed',t.dataset.tab===task));
  let title,desc;
  if(task==='compare'){
    title=r.choice===null?'两盏或多盏灯并列':`选<em>${lightName(r,r.choice)}</em>，${r.goal==='worst'?'最大':'平均'}色差 ${small(r.cost[r.choice])}`;
    if(isDemo('materials')&&isDemo('lamps')&&j.band==='auto'){
      desc='两盏候选灯照白板几乎一样。点一朵花，看看它单独会选哪盏。';
    }else desc=`${r.points.length} 件样品，相对${safe(r.reference.id)}估算换灯后的色差。数值越小，越接近原来的颜色。`;
  }else if(task==='measure'){
    const pick=r.points[r.suggestion];
    title=r.blocked?(r.blocked==='gray'?'先把灰阶拍稳':'先补齐相近的校准色'):r.updated?
      (r.choice===r.priorChoice?`补量后仍是 <em>${lightName(r,r.choice)}</em>`:`补量${safe(r.updated.id)}后，${r.choice===null?'两灯并列':'改选 <em>'+lightName(r,r.choice)+'</em>'}`):
      r.skip?'这次可以先不借仪器':`如果只能量一处，先试<em>${safe(pick.id)}</em>`;
    desc=r.blocked?(r.blocked==='gray'?'两张照片的灰阶不能支持当前换算。检查曝光和白平衡后再拍。':'有位置在色卡覆盖范围外。请补充相似的样片，用同一设置拍摄。'):
      r.updated?'新读数只替换测过的那一处。其他位置仍由色卡估计。':
      r.skip?'每处预计改善都小于 0.02。重要样品仍应核对实物。':
      `初估${r.priorChoice===null?'两灯并列':'选'+lightName(r,r.priorChoice)}。试算${safe(pick.id)}的 ${pick.possibilities} 种读数，有 ${pick.wouldSwitch} 种会改变选择。`;
  }else {
    const g=r.gray;
    title={retake:'有灰格对不上，建议重拍',compatible:'这组灰格可以用同一套比例解释',unusable:'灰格太接近，或读数接近黑白两端'}[g.state];
    desc={retake:'检查反光和取样位置。锁定曝光、白平衡和光线，再拍一张。',compatible:'这里只排查了灰阶矛盾。彩色物件仍可能偏色。',unusable:'换两块明暗分明、没有过曝的灰片，再输入两张照片的 sRGB 读数。'}[g.state];
  }
  $('#intro').innerHTML=`<div>
    <div class="overline"><span class="dot"></span> ${j.synthetic?'含合成示例':'外部表格'}${state().dirty?' · 未导出':''} ${r.band?'　/　'+r.band+' nm':''}</div>
    <h1>${title}</h1><p>${desc}</p></div>
    <div class="actionRow"><button id="change" class="primary">${icon('add')}用我的数据</button>
      <button id="edit" class="text">查看或改表</button></div>`;
  $('#change').onclick=()=>editor('blank');$('#edit').onclick=()=>editor('edit');
  if(task==='compare')compare();
  else if(task==='measure')measure();
  else gray();
}
function swatch(lab,extra=''){
  const {css,clipped}=C.render(lab);
  return `<i class="swatch ${extra}" style="background:${css}" title="${css}${clipped?' · 已裁到屏幕色域':''}"></i>`;
}
function compare(){
  const r=report(),v=state(),p=r.points[v.point],lamp=r.candidates[v.light];
  const illustrative=isDemo('materials');
  const max=Math.max(.001,...r.cost);
  const before=C.render(p.lab),after=C.render(p.colors[v.light]);
  const measures=[['worst','最大变化'],['average','平均变化']];
  const rows=r.candidates.map((c,i)=>`<button class="lamp" data-lamp="${i}" aria-pressed="${i===v.light}">
    <b>${safe(c.id)}${i===r.choice?'<small>整组选中</small>':''}</b>
    <i class="track"><i style="width:${r.cost[i]/max*100}%"></i></i>
    <strong>${small(r.cost[i])}</strong></button>`).join('');
  $('#desk').innerHTML=`<div class="bench">
    <section class="preview">
      <div id="split" class="art ${illustrative?'':'plain'}" style="--cut:${v.split}%">
        <canvas width="980" height="820" id="canvas0"></canvas>
        <canvas width="980" height="820" id="canvas1"></canvas>
        <div class="legend"><span>${safe(r.reference.id)}</span><span>${safe(lamp.id)}</span></div>
        <div class="hairline"><b>${icon('move')}</b></div>
        <input id="slider" type="range" aria-label="左右拖动比较原灯与候选灯" min="0" max="100" value="${v.split}">
      </div>
      <div class="caption"><h2>${safe(p.id)}</h2><span>${swatch(p.lab)}${icon('right')}${swatch(p.colors[v.light])} <b>ΔE₀₀　${small(p.delta[v.light])}</b></span></div>
      <p class="sub">${illustrative?'花形为程序绘制，':'拖动中线，'}屏幕仅作近似预览。${before.clipped||after.clipped?'部分颜色超出屏幕色域。':''}</p>
    </section>
    <section class="choices">
      <div class="rowline"><h2>整组怎么选</h2><div class="seg">
        ${measures.map(([key,t])=>`<button data-goal="${key}" aria-pressed="${key===r.goal}">${t}</button>`).join('')}
      </div></div>
      <p class="sub">比较${r.goal==='worst'?'每盏灯下变化最大的一件':'各件色差的算术平均'}，越小越好。点灯名预览。</p>
      <div class="lampList">${rows}</div>
      <div class="listTitle"><h2>单独看每件</h2><span>${r.points.length} 件样品</span></div>
      <div class="parts"><div class="part meta"><span>样品</span><span>各自首选</span><span>${safe(lamp.id)}色差</span></div>
      <div class="scrollParts">
        ${r.points.map((t,i)=>`<button class="part" data-point="${i}" aria-pressed="${v.point===i}">
          <span>${swatch(t.lab)}${safe(t.id)}</span><span>${lightName(r,t.individual)}</span>
          <strong>${small(t.delta[v.light])}</strong></button>`).join('')}
      </div></div>
    </section>
  </div>
  ${comparisonTable(r)}`;
[before,after].forEach((color,i)=>{
    const canvas=$('#canvas'+i);
    if(illustrative)Botany.draw(canvas,v.point===1?'stock':'carnation',color.rgb);
    else {const ctx=canvas.getContext('2d');ctx.fillStyle=color.css;ctx.fillRect(0,0,canvas.width,canvas.height)}
  });
  $('#slider').oninput=e=>{v.split=+e.target.value;$('#split').style.setProperty('--cut',v.split+'%')};
  for(const item of $$('[data-lamp],[data-point],[data-goal]'))item.onclick=()=>{
    const y=$('.lampList').scrollTop,z=$('.scrollParts').scrollTop;
    const {goal,lamp,point}=item.dataset;
    if(goal){
      if(goal===r.goal)return;
      const job={...v.job,goal};v.job=job;v.report=E.run(job);v.light=v.report.choice??0;v.dirty=true;
    }else if(lamp!=null)v.light=+lamp;
    else v.point=+point;
    const details=$('#readings').open;
    render();
    $('#readings').open=details;
    $('.lampList').scrollTop=y;$('.scrollParts').scrollTop=z;
    const selected=$(goal?'[data-goal="'+goal+'"]':lamp!=null?'[data-lamp="'+lamp+'"]':'[data-point="'+point+'"]');
    selected.focus({preventScroll:true});
    if(goal)$('[data-lamp][aria-pressed=true]').scrollIntoView({block:'nearest'});
    if(innerWidth<730&&!goal&&$('#split').getBoundingClientRect().top<60)$('#split').scrollIntoView({block:'start'});
  };
}
function comparisonTable(r){
  const cells=r.candidates.map((c,i)=>`<tr><th>${safe(c.id)}</th><td>${fixed(c.duv,6)}</td><td>${fixed(c.powerDistance,4)}</td>
    <td>${fixed(r.evaluations[i].average,4)}</td><td>${fixed(r.evaluations[i].worst,4)}</td><td>${safe(r.evaluations[i].critical)}</td></tr>`).join('');
  return `<details class="reading" id="readings"><summary>核对每盏灯的白点与样品读数</summary>
      <p>相对${safe(r.reference.id)}，各灯等亮，白点按每盏灯单独计算。白点距离用 u′v′，灯谱距离为归一化后逐波长的均方根差。两者都小，也可能照出不同的颜色。</p>
      <div class="overflow"><table><thead><tr><th>候选</th><th>白点距离</th><th>灯谱距离</th><th>平均色差</th><th>最大色差</th><th>最受影响</th></tr></thead><tbody>${cells}</tbody></table></div>
      <p>逐件色差按 CIEDE2000 计算。${r.band==='400-700'?'当前只比较 400–700 nm，未测两端可能改变排序。':''}可导出完整 CSV。</p>
      <div class="overflow"><table><thead><tr><th>样品</th>${r.candidates.map(c=>'<th>'+safe(c.id)+'</th>').join('')}</tr></thead>
      <tbody>${r.points.map(p=>`<tr><th>${safe(p.id)}</th>${p.delta.map(d=>'<td>'+fixed(d,4)+'</td>').join('')}</tr>`).join('')}</tbody></table></div>
    </details>`;
}
function measure(){
  const r=report(),a=r.updated,eligible=!r.blocked&&!r.skip;
  const readyExample=isDemo('spots')&&isDemo('lamps')&&isDemo('calibration')&&isDemo('rgb');
  const pick=r.points[r.suggestion],other=r.points[r.uncertain];
  const largest=Math.max(.001,...r.points.map(p=>p.value));
  const gainRows=r.points.map((p,i)=>`<div class="gainRow ${eligible&&i===r.suggestion?'high':''}">
    <b>${safe(p.id)} ${p.outside?'<small>超出色卡</small>':a?.index===i?'<small>已补量</small>':''}</b>
    <i class="track"><i style="width:${p.value/largest*100}%"></i></i><strong>${small(p.value,3)}</strong></div>`).join('');
  const costmax=Math.max(.001,...r.cost,...(a?.cost??[]));
  const costs=(v,choice)=>v.map((n,i)=>`<div class="gainRow ${!r.blocked&&i===choice?'high':''}">
    <b>${lightName(r,i)}</b><i class="track"><i style="width:${n/costmax*100}%"></i></i><strong>${small(n)}</strong>
    </div>`).join('');
  $('#desk').innerHTML=`<div class="measure">
    <section class="forecast">
      <h2>哪盏灯更接近原灯</h2>
      <p>每种可能里先找变化最大的一件，再取平均。越小越好。</p>
      <h3>只看相机　·　${stepName(r,r.priorChoice)}</h3>
      ${costs(r.cost,r.priorChoice)}
      ${a?`<h3>补量${safe(a.id)}后　·　${stepName(r,r.choice)}</h3>${costs(a.cost,r.choice)}
        <p>只看${safe(a.id)}，${lightName(r,0)}的色差为 ${small(a.reading[0])}，${lightName(r,1)}为 ${small(a.reading[1])}。</p>`:''}
      <div class="measureActions">
        ${readyExample&&!r.blocked&&!a?'<button id="reveal" class="primary">试着量松绿 '+icon('right')+'</button>':''}
        ${a?'<button id="undo">回到精测前</button>':''}
        ${r.blocked?'<button id="correction">检查输入</button>':'<button id="supply" class="'+(!readyExample?'primary':'')+'">'+(a?'替换':'导入')+'精测光谱</button>'}
      </div>
      <p class="footNote">${readyExample?'这组是专门挑选的合成示例。':'精测需提供一个位置的反射谱。'}${r.gray?'灰阶检查见下。':'本单未检查两次拍摄的灰阶。'}</p>
    </section>
    <section class="priority">
      <h2>${a?'量之前的打算':'量一次能改善多少'}</h2>
      <p>试算量完这一处再选灯，预计能减少多少色差。越大越值得量。</p>
      <div class="gains">${gainRows}</div>
      <div class="remark">${r.blocked?'请先修正输入。保留表格便于找到原因。':
        `${r.skip?'目前预计收益很小。':`量<b>${safe(pick.id)}</b>预计能减少 ${small(pick.value,3)}。`}
          ${r.uncertain===r.suggestion?'这一处的预测波动也最大。':`<b>${safe(other.id)}</b>的波动最大，试算 ${other.possibilities} 次，有 ${other.wouldSwitch} 次改选。`}`}</div>
    </section>
  </div>
  <details class="reading" id="readings"><summary>核对预计改善、波动与校准</summary>
    <p>用 ${r.sampleCount} 块已知色样拟合。轮流遮住一块预测，其反射率的均方根误差是 ${fixed(r.looRmse,4)}。这衡量色卡内部的预测，无法保证新材料同样准。</p>
    <div class="overflow"><table><thead><tr><th>位置</th>${r.candidates.map(c=>`<th>${safe(c.id)} 预计色差</th>`).join('')}<th>较大波动</th><th>改选次数</th><th>预计改善</th></tr></thead><tbody>
    ${r.points.map(p=>`<tr><th>${safe(p.id)}</th><td>${fixed(p.predicted[0],4)}</td><td>${fixed(p.predicted[1],4)}</td>
      <td>${fixed(Math.max(...p.spread),4)}</td><td>${p.wouldSwitch} / ${p.possibilities}</td><td>${fixed(p.value,4)}</td></tr>`).join('')}
    </tbody></table></div>
    <p>用相近色卡位置的留一残差生成候选读数，逐处独立组合。改选次数仅统计这些试算，不能当作现场成功概率。0.02 是操作提示线，重要决策请核对实物。</p>
    ${r.band==='400-700'?'<p>当前只覆盖 400–700 nm。缺失两端可能改变排序。</p>':''}
  </details>
  ${r.gray?grayDetails(r.gray):''}`;
  if($('#reveal'))$('#reveal').onclick=()=>updateReading(D.reading);
  if($('#undo'))$('#undo').onclick=()=>updateReading('');
  if($('#supply'))$('#supply').onclick=()=>editor('reading');
  if($('#correction'))$('#correction').onclick=()=>editor('edit');
}
function updateReading(table){
  const t=job();
  const next=create({...t,synthetic:t.synthetic||table.trim()===D.reading.trim(),tables:{...t.tables,reading:table}},true);
  jobs[task]=next;closeBox();render();
}
function grayDetails(g){
  const txt={retake:'有矛盾，检查取样或重拍',compatible:'比例相容',unusable:'缺少有效灰阶'};
  const cells=(q,n)=>q.map(c=>`<tr>
    <th>${c.channel}　±${n}</th>
    <td>${fixed(c.lo,4)}</td><td>${fixed(c.hi,4)}</td>
    <td>${!c.valid?'不可读':c.conflict?'下限高过上限':'有交集'}</td></tr>`).join('');
  return `<details class="reading"><summary>灰阶检查　·　${txt[g.state]}</summary>
    <p>把 8 位 sRGB 换成线性亮度，算同一块灰前后两次读数的比值。每次读数允许上下偏 1。本组若能共用一个比例，最大的下限不会超过最小的上限。另列偏 2 时的结果，查看假设的影响。</p>
    <div class="overflow"><table><thead><tr><th>通道和容差</th><th>最大下限</th><th>最小上限</th><th>判断</th></tr></thead>
    <tbody>${cells(g.checks,1)}${cells(g.loose,2)}</tbody></table></div>
    <p>灰格可共同解释也可能整体变亮，彩色物体、局部阴影和自动处理仍需另查。这个检查不会更改 RGB 或替你校色。</p></details>`;
}
function gray(){
  const g=report().gray,good=g.state==='compatible';
  const lines=g.checks.map(c=>{
    const v=c.intervals;
    const left=Math.min(...v.map(s=>s.lo)),right=Math.max(...v.map(s=>s.hi));
    const pct=n=>7+86*(n-left)/(right-left||1);
    return `<section class="channel"><h2>${({R:'红',G:'绿',B:'蓝'})[c.channel]}通道
      <small class="${c.conflict?'bad':''}">${!c.valid||g.state==='unusable'?'检查灰格':c.conflict?'对不上':'有交集'}</small></h2>
      ${c.valid?`<div class="ranges">${!c.conflict?`<i class="intersection" style="left:${pct(c.lo)}%;width:${pct(c.hi)-pct(c.lo)}%"></i>`:''}
        ${v.map(s=>`<div class="range"><span>${safe(s.id)}</span><span>${fixed(s.lo,3)} – ${fixed(s.hi,3)}</span>
        <div><i style="left:${pct(s.lo)}%;width:${pct(s.hi)-pct(s.lo)}%"></i></div></div>`).join('')}</div>`:'<p>灰格太暗或太亮，换一块再读。</p>'}
      <p class="sub">${c.valid?'容差放宽到 ±2 时，'+(!g.loose[g.checks.indexOf(c)].valid?'有灰格太暗或太亮。':g.loose[g.checks.indexOf(c)].conflict?'仍有矛盾。':'存在共同区间。'):'请核对原图。'}</p>
      </section>`;
  }).join('');
  $('#desk').innerHTML=`<div class="grayPanel">
    <div class="rowline"><h2>每格前后的亮度比值</h2>
      ${job().synthetic?`<button id="swapGray">${good?'看有冲突的例子':'看重拍后的例子'} ${icon('right')}</button>`:''}</div>
    <p>同一通道内看横条有没有交集。浅绿为共同区间。各通道单独定标，灰格来自两次取样。</p>
    <div class="channels">${lines}</div></div>${grayDetails(g)}`;
  if($('#swapGray'))$('#swapGray').onclick=()=>{
    const n=create({...job(),tables:{gray:good?D.gray:D.still}});
    replaceCurrent(n,'替换');
  };
}
const hints={
  lamps:'第一盏为原灯。各列为非负相对功率。',
  materials:'每一列是一件样品，反射率从 0 到 1。',
  calibration:'12–200 个色卡位置，每列是一个位置的反射率。',
  rgb:'色卡位置名与反射谱相同。三通道在 0–255 之间，行序可变。',
  spots:'2–32 个展品位置，与色卡用同一相机、光线、曝光、处理和量纲。',
  reading:'只需一处。列名与待测位置相同，反射率从 0 到 1。',
  gray:'输入两张照片里对应的 2–12 个灰格。使用 8 位 sRGB。'
};
const keys={lamps:'nm,原灯,甲灯,乙灯',materials:'nm,样品一,样品二',calibration:'nm,C01,C02,…',rgb:'id,r,g,b',spots:'id,r,g,b',reading:'nm,位置名',gray:'id,r0,g0,b0,r1,g1,b1'};
function editor(mode){
  const reading=mode==='reading',blank=mode==='blank',base=job();
  const fieldsHere=reading?['reading']:fields[task];
  const start=reading?report().points[report().suggestion].id:null;
  const note=reading?'一列读数就够。位置可选 '+report().points.map(p=>p.id).join('、')+'。':
    task==='gray'?'0 代表第一次，1 代表第二次。每格取相同区域，避开反光。':
    'UTF-8 CSV 或制表符分隔。波长从小到大，相邻最多 10 nm。反射率若是百分数，请先除以 100。';
  const html=`<p>${safe(note)}</p>
    ${!reading&&task!=='gray'?`<label class="band">波长范围 <select id="band">
      <option value="auto">自动取共同波段</option><option value="380-780">380–780 nm</option>
      <option value="400-700">400–700 nm</option></select></label>`:''}
    <div class="editgrid">${fieldsHere.map(k=>{
      const optional=task==='measure'&&!reading&&['reading','gray'].includes(k);
      return `<section>
        <div class="rowline"><label for="t-${k}">${E.names[k]}${optional?' · 可选':''}</label>
          <button id="pick-${k}">选文件</button><input type="file" accept=".csv,.tsv,.txt" id="f-${k}" hidden></div>
        <p>${hints[k]}${k==='lamps'&&task==='measure'?'请给两盏候选。':''}</p>
        <textarea id="t-${k}" rows="${fieldsHere.length===1?7:3}" placeholder="${safe(reading?'nm,'+start:keys[k])}" spellcheck="false"></textarea>
        <div class="rowline"><span class="fileline" id="meta-${k}"></span>
        <button class="text" id="template-${k}">下载示例表</button></div></section>`;
    }).join('')}</div>
    <div class="modalFoot"><p id="error" role="alert"></p><div class="rowline">
      <button id="cancel">取消</button>
      <button id="apply" class="primary">${reading?'更新这一处':'计算这组读数'} ${icon('right')}</button>
    </div></div>`;
  popup(reading?'补一处反射谱':titles[task]+' · '+(blank?'新表':'当前表'),html,fieldsHere.length>1);
  if($('#band'))$('#band').value=blank?'auto':base.band;
  const value=k=>$('#t-'+k).value.trim();
  for(const k of fieldsHere){
    const ta=$('#t-'+k),upload=$('#f-'+k);
    ta.value=blank||reading?'':base.tables[k]||'';
    const count=()=>$('#meta-'+k).textContent=value(k)?(value(k).split(/\r?\n/).length-1)+' 行数据':'可直接粘贴';
    ta.oninput=count;count();
    $('#pick-'+k).onclick=()=>upload.click();
    $('#template-'+k).onclick=()=>download('demo-'+k+'.csv','\uFEFF'+D[k]);
    upload.onchange=async()=>{
      if(!upload.files.length)return;
      $('#apply').disabled=true;
      try{ta.value=await readFile(upload.files[0],6e6);count();$('#error').textContent=''}
      catch(e){$('#error').textContent=e.message}
      finally{upload.value='';$('#apply').disabled=false}
    };
  }
  $('#cancel').onclick=closeBox;
  $('#apply').onclick=()=>{
    try{
      if(reading){
        if(!value('reading'))throw Error('请给出一个待测位置的精测表。');
        return updateReading(value('reading'));
      }
      const tables=Object.fromEntries(fieldsHere.filter(k=>value(k)).map(k=>[k,value(k)+'\n']));
      const synthetic=Object.entries(tables).some(([k,t])=>t===D[k]||k==='gray'&&t===D.still);
      const next=create({format:E.format,task,tables,goal:blank?'worst':base.goal,band:$('#band')?.value??'auto',synthetic},true);
      if(blank)replaceCurrent(next);
      else {jobs[task]=next;closeBox();render()}
    }catch(e){$('#error').textContent=e.message}
  };
}
async function readFile(file,cap){
  if(file.size>cap)throw Error('文件超过 '+cap/1e6+' MB。请分批读取。');
  try{return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())}
  catch{throw Error('读不到 UTF-8 文本，请检查文件类型与编码。')}
}
function download(name,contents){
  const blob=new Blob([contents],{type:name.endsWith('.csv')?'text/csv;charset=utf-8':'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function saveBox(){
  popup('导出这一单',`<p>工作单能恢复输入并重算，报告只保留结果。当前为「${titles[task]}」。</p>
    <div class="exports">
      <button id="work">${icon('down')}<span><b>工作单</b><small>含全部原始表格，可在命令行或本页接着用</small></span></button>
      <button id="csv">${icon('down')}<span><b>核对表 · CSV</b><small>在电子表格中逐项核对</small></span></button>
      <button id="json">${icon('down')}<span><b>读数报告 · JSON</b><small>供脚本批量处理，可能包含样品名称和预测光谱</small></span></button>
    </div><p id="fileState" role="status">请在下载列表里确认文件已保存。</p>`);
  const now=new Date().toISOString().replace(/\D/g,'').slice(0,14);
  for(const k of ['work','csv','json'])$('#'+k).onclick=()=>{
    const data=k==='work'?JSON.stringify(job(),null,2):k==='csv'?E.toCSV(report()):JSON.stringify(report(),null,2);
    const filename=task+'-'+now+(k==='work'?'.spectral.json':'.'+k);
    download(filename,data);
    $('#fileState').textContent='已请求导出 '+filename+'，请在下载列表确认。';
    if(k==='work'){state().dirty=false;render()}
  };
}
function explain(){
  popup('拿自己的读数试',`<div class="help">
    <h3>已经有反射谱</h3><p>选「按样品选灯」，点「用我的数据」。灯谱第一列为波长 nm，第二列为原灯，其余为候选。材料表填各处反射率，按波长插到 1 nm，选与原灯相比色差最小的灯。</p>
    <h3>手里只有颜色读数</h3><p>选「只量一处」。需要同一条件拍摄的色卡与展品 RGB，以及这张色卡的反射谱、原灯和两盏备选灯的光谱。程序现场拟合，从相近位置取残差试算。普通照片单独一张无法选灯。</p>
    <h3>前后两次拍摄条件可能变了</h3><p>选「检查灰阶」。从同一组灰片取两次对应的 sRGB 读数。检查每个通道能否找到一个统一比例。通过也不能说明拍摄条件相同。</p>
    <h3>怎样理解数值</h3><p>按 CIE 1931 2° 标准观察者等亮归一化，每盏灯以自身白点换到 Lab，再算 ΔE₀₀。适合不发光、无明显镜面或荧光的材料。用于选样和安排复核，决定前请核对实物。</p>
    <p>色匹配函数由 CIE 提供，2019，DOI 10.25039/CIE.DS.xvudnb9b，CC BY-SA 4.0。许可见 reference/NOTICE.md。示例数据与花形为程序合成。</p>
    <button id="demoAgain">回到本页合成示例</button></div>`);
  $('#demoAgain').hidden=task!=='gray'&&!CIEObserver.ready();
  $('#demoAgain').onclick=()=>replaceCurrent(demo(task),'重置');
}
$$('[data-tab]').forEach(el=>el.onclick=()=>loadTab(el.dataset.tab));
$('#load').onclick=()=>$('#fileWork').click();
$('#fileWork').onchange=async e=>{
  const input=e.target,file=input.files[0];if(!file)return;
  try{
    const data=await readFile(file,40e6);
    let next;
    try{next=JSON.parse(data)}catch{throw Error('请打开 .spectral.json 工作单。CSV 表请点「用我的数据」。')}
    if(replaceCurrent(create(next)))notify('工作单已打开，读数已重算。');
  }catch(e){fail(e)}
  finally{input.value=''}
};
$('#save').onclick=saveBox;$('#closeBox').onclick=closeBox;$('#help').onclick=explain;
window.addEventListener('beforeunload',e=>{
  if(Object.values(jobs).some(x=>x.dirty)){e.preventDefault();e.returnValue=true}
});
async function launch(){
  const source=document.getElementById('local-observer');
  if(source){
    try{
      const bytes=Uint8Array.from(atob(source.textContent),c=>c.charCodeAt(0));
      await CIEObserver.load(bytes);
    }catch(e){fail(e)}
  }
  const urlTask=location.hash.slice(1);
  loadTab(Object.hasOwn(fields,urlTask)?urlTask:CIEObserver.ready()?'compare':'gray');
  window.__ready=true;
}
launch();
