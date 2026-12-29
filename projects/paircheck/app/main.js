'use strict';
const catalog=PairSamples.catalog;
const labelPair=pair=>pair.map(i=>i+1).join(' ↔ ');
const statusText=PairWork.LABEL;
let current=null, marks=true, reverse=false;
function present(obj) {
  current=obj;
  marks=true;reverse=false;
  $('#workspace').hidden=false;$('#further').hidden=false;$('#loading').hidden=true;$('#save').disabled=false;
  $('#title').textContent=obj.title;$('#source').textContent=obj.source;
  $('#description').textContent=obj.description;
  $('#credit').textContent='图案由程序绘制';
  $('#hint').textContent='点编号看两张原图的同一处';
  $('#toggleMarks').innerHTML=icon('eye')+'隐藏标记';
  update();
  window.scrollTo(0,0);window.__ready=true;
}
function suggest(){return PairWork.selected(current.result,current.mode)}
function drawViews() {
  if(!current)return;
  const {pairs}=suggest();
  const draw=['other','yes'].includes(current.review.state)?current.review.pairs:current.review.state==='no'?[]:pairs;
  current.photos.forEach((p,i)=>sheet(i,p,draw,marks));
  $('#hint').textContent=['other','yes'].includes(current.review.state)?'标记已按你的复核更新，点编号看原图':'点编号看两张原图的同一处';
}
function update() {
  const s=current;

  for(const b of $$('[data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===s.mode);
  for(const b of $$('[data-case]'))b.setAttribute('aria-pressed',b.dataset.case===s.id);
  drawViews();verdict();analysisDetail();
  $('#order').hidden=s.mode!=='flat'||s.result.flat.gate.state==='multiple';
  if(!$('#order').hidden&&$('#order').open)conditions();
}
function verdict(){
  const {mode,result,review,id}=current,{g,pairs,conflict}=suggest(),texture=mode==='pattern';
  const n=pairs.length,filled=review.state!=='todo';
  const title=n===2?'分两对查':n===1?'先看这两处':g.state==='review'?'先别动，补拍一次':'暂未找到明显换位';
  const mismatch=texture&&conflict;
  let reason=texture?'试换后，两边都更像参照。这里同时看颜色和纹理。':'把两处对调后，双方颜色都更接近各自的参照。';
  if(n===2)reason='第一对之外，还有两处互换后也更像参照。请分别核对。';
  const repeated=!texture&&result.rgb.some(items=>new Set(items.map(v=>v.join(','))).size!==items.length);
  if(mismatch&&n)reason='中心颜色和整块纹理指向不同位置。先看花纹或编号，再决定。';
  if(!n)reason=g.state==='review'?'没有足够把握点名。请恢复参照时的光线，避开反光，重新点在同一面。':'这些取样点没有给出明确的一对。外观接近的物品仍可能互换，请看背签。';
  if(repeated)reason='有位置读到完全相同的颜色，单靠照片分不清。请核对背签。'+(n?'这对也要人工复核。':'');
  const sign=texture?'颜色与纹理':'中心颜色';
  const back=n<2&&!texture&&PairWork.describeDecision(result,{mode,review:project.rounds[activeRound].review,lookup:{limit:current.limit,known:PairWork.toOne(current.known)}}).order.sharedSlot;
  const disputed=review.state==='yes'&&!PairWork.samePairs(review.pairs,pairs);
  const verifyLink=`<button class="primary" id="confirm">${icon(filled?'check':'scan')}${filled?'修改复核':'记下核对结果'}</button>`;
  $('#verdict').innerHTML=`
    <div class="kicker"><span><b class="signal ${!n?'amber':''}"></b>${filled?statusText[review.state]:'待你核对'}</span><span>${current.photos[0].pos.length} 处 · ${sign}</span></div>
    <h2>${title}</h2>
    ${n?`<div class="answer">${pairs.map((p,i)=>`<button class="pair a${i}" data-pair="${p[0]}" aria-label="查看 ${labelPair(p)}">${p[0]+1} ${icon('swap')} ${p[1]+1}</button>`).join('')}</div>`:''}
    <p class="reason">${reason}</p>
    ${n?`<div class="comparison">
      <div class="pairhead"><span>参照</span><span>${reverse?'试换后':'现在'}</span><button class="textbutton" id="try">${icon('swap')}${reverse?'恢复原位':'试换回来'}</button></div>
      <div class="strips">${pairs.flatMap(pair=>pair.map((a,k)=>strip(a,reverse?pair[1-k]:a))).join('')}</div>
    </div>`:`<div class="quiet">${texture?`<button class="plain" id="retry">${icon('image')} 换一张待核照片</button>`:`<button class="plain" id="ask">${icon('scan')} 只翻一张背签</button>`}</div>`}
    ${n&&back?`<button id="ask" class="textbutton back">按明暗先后，还可查 ${back} 号背签</button>`:''}
    <div class="decision">
     ${disputed?'<p class="noted">人工记录与重算建议不同。请以原单和实物为准。</p>':''}
     ${filled?`<div class="noted">${safe(reviewLabel())}${review.memo?' · '+safe(review.memo):''}</div>`:''}
     ${verifyLink}
     ${id&&!current.edited?'<button class="plain answerKey" id="actual">查看示例答案</button>':''}
    </div>`;
  $$('[data-pair]').forEach(b=>b.onclick=()=>inspect(1,+b.dataset.pair));
  $$('.patch').forEach(b=>{
    const side=+b.dataset.side,i=+b.dataset.point;
    fillThumb($('canvas',b),current.photos[side],i,current.layout==='grid'?.69:1);
    b.onclick=()=>inspect(side,i);
  });
  if($('#try'))$('#try').onclick=()=>{reverse=!reverse;verdict();$('#try').focus({preventScroll:true})};
  $('#confirm').onclick=()=>reviewDialog();
  if($('#retry'))$('#retry').onclick=()=>beginUpload('retake');
  if($('#ask'))$('#ask').onclick=()=>{$('#order').open=true;conditions();$('#order').scrollIntoView({block:'start',behavior:'smooth'})};
  if($('#actual'))$('#actual').onclick=()=>modal($('#pop'),'这组样片怎样生成',`<p>${catalog[id][4]}</p><p class="fine">这是程序生成的样例。改变取样大小和比对方式，也可能改变建议。</p>`);
}
function strip(a,b) {
  return `<div class="strip">
    ${[a,b].map((v,i)=>`<button class="patch" data-side="${i}" data-point="${v}" aria-label="${i?'待核':'参照'}第 ${v+1} 处"><canvas width="126" height="126"></canvas><span>${v+1}</span></button>`).join('')}
    <span class="route">${reverse?`移到 ${a+1} 号`:'第 '+(a+1)+' 处'}</span>
  </div>`;
}
function analysisDetail(){
  const {result:r,mode}=current,{flat,texture,rgb}=r;
  const {g,pairs}=suggest();
  const text=pair=>pair.length?pair.map(labelPair).join('、'):'暂不指认';
  const fmt=a=>a.toFixed(2);
  $('#methods').innerHTML=`<div class="explain">
    <article><h3>不同范围怎么看</h3>
      <p>中心颜色　<b>${text(flat.gate.show.map(i=>flat.list[i]))}</b><br>
      颜色与纹理　<b>${text(texture.show.map(i=>flat.list[i]))}</b></p>
      <p>纯色片看中央 7 × 7 个点。纹理模式把取样边长放大三倍，容易混进背景。点编号看取样框。</p>
    </article>
    <article><h3>${pairs.length?'试换前后相差多少':'证据不足时怎么办'}</h3><p>${pairs.length?`第一对的差距由 ${fmt(g.d0)}、${fmt(g.d1)} 降到 ${fmt(g.u)}、${fmt(g.v)}。越小越像，数值只在这组图、同一模式内比较。`:'先核对两图的编号方向和取样范围。再恢复光线，尽量正对拍摄。'}</p>
    <button class="textbutton" id="secondShot">${icon('image')}只换待核照片</button></article>
    <article><h3>已知恰好有一对换位？</h3>
      ${pairs.length?'<p>先看上面的取样框，再与实物背签核对。不同看法可以留在疑问里。</p>':g.tied||(mode==='flat'&&rgb.some(a=>new Set(a.map(v=>v.join(','))).size<a.length))?'<p>有并列或重复的颜色。先查背签，照片给不出唯一线索。</p>':'<p>只有另有记录能确定恰好换了一对，才可看未过线的猜测。顺序没变时也会猜出一对。</p><button id="onlyOne" class="textbutton" aria-expanded="false">我已确认恰有一对，查看线索</button><p id="tentative" role="status"></p>'}</article>
  </div><div class="sampleList">${rgb[0].map((c,i)=>`<button class="raw" data-pos="${i}"><b>${i+1}</b>${rgb.map(mat=>`<span><i style="background:rgb(${mat[i].join(',')})"></i>${mat[i].join(' ')}</span>`).join('')}</button>`).join('')}</div><p class="fine">每行依次为位置、参照 RGB 和待核 RGB，每个通道从 0 到 255。点一行看原图。</p>`;
  const opt=$('#onlyOne');
  if(opt)opt.onclick=()=>{
    const preview=$('#tentative'),open=opt.getAttribute('aria-expanded')==='false';
    opt.setAttribute('aria-expanded',String(open));
    opt.textContent=open?'收起线索':'我已确认恰有一对，查看线索';
    preview.replaceChildren();
    if(!open)return;
    const [a,b]=flat.list[g.k];
    preview.textContent=(mode==='flat'?'中心颜色':'颜色与纹理')+'排在最前的是 '+labelPair([a,b])+'。未过提示线，先核对背签，请勿据此移动。';
    for(const i of [a,b]){
      const btn=document.createElement('button');
      btn.textContent='看 '+(i+1)+' 号原图';btn.className='textbutton';
      btn.onclick=()=>inspect(1,i);
      preview.append(btn);
    }
  };
  $('#secondShot').onclick=()=>beginUpload('retake');
  $$('.raw').forEach(b=>b.onclick=()=>inspect(1,+b.dataset.pos));
}
function conditions(){
  const s=current;
  if(!s.env)s.env=MatchBoard.envelope(...s.result.rgb);
  const renderChoice=()=>{
    const o=MatchBoard.options(s.env,s.limit,s.known),k=o.top,total=o.pos.length;
    const heading=!total?'没有符合假设的摆法':total===1?o.id?'只剩原样摆放':'只剩 '+labelPair(o.choices[0]):o.common?`先翻看 ${k+1} 号`:`可先查 ${k+1} 号`;
    const what=!total?'请检查背签、重拍或重新考虑是否有多对错位。':total===1?'还需对照实物。光照超出假设也能让错误答案看似唯一。':
      (o.common?'所有可能都牵涉这一个位置。':'这个位置涉及 '+o.counts[k]+' 种换法。')+'如果物件背面有原位编号，可在下方填入。';
    $('#possibilities').innerHTML=`<h3>${heading}</h3><p>${what}</p>
    <p class="chips">${o.choices.slice(0,7).map(a=>`<span>${a[0]===-1?'原样':labelPair(a)}</span>`).join('')} ${total>7?'等 '+total+' 种':''}</p>
    ${total>1?`<div class="choice"><button class="textbutton" id="checkLabel">看 ${k+1} 号</button>
      <select id="labelNum" aria-label="它原本的位置"><option value="">背面标的是…</option>${Array.from({length:s.env.n},(_,i)=>`<option value="${i}">原位 ${i+1}</option>`).join('')}</select></div>`:''}
    ${s.known.length?`<p>已查看　${s.known.map(([a,b])=>`${a+1} 号来自 ${b+1}`).join('，')}　<button class="textbutton" id="resetLabels">撤回</button></p>`:''}
    ${total===1&&!o.id?'<button id="markKnown">在复核单中填入这对</button>':''}`;
    if($('#labelNum'))$('#labelNum').onchange=e=>{if(e.target.value!==''){s.known.push([k,+e.target.value]);touch();renderChoice();verdict()}};
    if($('#checkLabel'))$('#checkLabel').onclick=()=>inspect(1,k);
    if($('#resetLabels'))$('#resetLabels').onclick=()=>{s.known.pop();touch();renderChoice();verdict()};
    if($('#markKnown'))$('#markKnown').onclick=()=>reviewDialog(o.choices[0]);
    $('#amount').textContent='±'+s.limit;
  };
  $('#condition').innerHTML=`<div id="possibilities"></div><section>
    <h3>试着改变光线误差</h3><p>只适合纯色、至多换过一对。假设参照里相差超过 2 级的同一通道，换灯后仍能保持明暗先后。允许待核图每个通道上下浮动。</p>
    <label class="slider"><input type="range" min="0" max="128" id="tolerance" value="${s.limit}" aria-label="允许浮动"><output id="amount"></output></label>
    <p class="fine">±12 是演示值。调大时更多摆法说得通。强烈偏色、反光、背签写错都会破坏判断。</p></section>`;
  $('#tolerance').oninput=e=>{s.limit=+e.target.value;touch();renderChoice();verdict()};
  renderChoice();
}
$('#order').ontoggle=()=>{if(current&&$('#order').open)conditions()};
$('#toggleMarks').onclick=e=>{marks=!marks;e.currentTarget.innerHTML=icon('eye')+(marks?'隐藏标记':'显示标记');drawViews()};
$('#picks').innerHTML=Object.entries(catalog).map(([id,v])=>`<button data-case="${id}" aria-label="${v[0]}"><i style="--left:${v[5]};--right:${v[6]}"></i>${v[1]}</button>`).join('');
$$('[data-case]').forEach(b=>b.onclick=()=>example(b.dataset.case));
$$('[data-mode]').forEach(b=>b.onclick=()=>{
  if(current.mode===b.dataset.mode)return;
  current.mode=b.dataset.mode;reverse=false;touch();update();
});
$('#help').onclick=()=>modal($('#pop'),'两张照片怎么拍',`
  <ol class="tips"><li><b>同样多的物件，同样的位置</b><p>适合四件以上、怀疑其中两件换位的色样和陈列。场景少件、多件、遮挡时先清点。</p></li>
  <li><b>先还原光线，尽量拍正</b><p>保持上下方向相同，关掉滤镜。纯色片取中间，织物取大块。让两次取点落在各自相同的表面。</p></li>
  <li><b>给位置编号</b><p>格子板按顺时针点四个角格的中心。散放时，两张照片都按同一空间次序逐件点。即使红笔跑到了右侧，左侧的位置仍叫 1。</p></li>
  <li><b>最后看背面</b><p>点照片编号放大。两张照片都分不清的同色物件，问实物编号比猜更可靠。下载工作单可恢复照片和复核意见。只想分享结论，可导出不含照片的表格。</p></li></ol>`);
$('#new').onclick=()=>{if(allowExit())beginUpload('new')};
$('#align').onclick=()=>beginUpload('edit');
$('#save').onclick=()=>saveDialog();
let resizeTimer;
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(drawViews,110)});
window.addEventListener('DOMContentLoaded',()=>example(new URLSearchParams(location.search).get('case')||'cloth'));
