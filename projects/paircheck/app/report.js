'use strict';
function reviewLabel(s=current.review){
  return statusText[s.state]+(s.pairs.length?'　'+s.pairs.map(labelPair).join('、'):'')+(s.flags?.length?' · 查 '+s.flags.join('、')+' 号':'');
}
function reviewDialog(custom) {
  const dialog=$('#pop'),old=current.review, pairs=suggest().pairs;
  const start=custom?'other':old.state==='todo'?'unsure':old.state;
  const n=current.photos[0].pos.length;
  const prior=custom||old.pairs[0]||pairs[0]||[0,1];
  const choices=Object.keys(statusText).filter(k=>k!=='todo'&&(k!=='yes'||pairs.length));
  modal(dialog,'你看到的结果',`<div class="reviewForm">
   <p>工具建议　<b>${pairs.map(labelPair).join('、')||'暂无明确的一对'}</b></p>
   <div class="radio">${choices.map(k=>`<label><input type="radio" name="judgement" value="${k}" ${k===start?'checked':''}>${statusText[k]}</label>`).join('')}</div>
   <div id="others">
    ${prior.map((v,j)=>`<select id="slot${j}" aria-label="第 ${j+1} 个位置">${Array.from({length:n},(_,i)=>`<option value="${i}" ${v===i?'selected':''}>第 ${i+1} 处</option>`).join('')}</select>`).join(icon('swap'))}
   </div>
   <label class="memo">仍要查的位置（可留空）<input type="text" id="flags" placeholder="如 3、10" maxlength="500" value="${old.flags.join('、')}"></label>
   <label class="memo">现场备注（可留空）<textarea id="memo" maxlength="400" rows="2" placeholder="样品盘名称、背签编号、补拍条件…">${safe(old.memo)}</textarea></label>
   <p id="reviewError" class="fine">选择与你看到的实物相符的一项，再下载工作单。</p>
   <div class="end"><button id="record">记下并返回</button><button class="primary" id="recordSave">记下并保存 ${icon('down')}</button></div></div>`);
  const chosen=()=>$('input[name="judgement"]:checked').value;
  const toggle=()=>$('#others').hidden=chosen()!=='other';
  $$('.radio input').forEach(b=>b.onchange=toggle);toggle();
  function set(save){
    const state=chosen(),a=+$('#slot0').value,b=+$('#slot1').value;
    if(state==='other'&&a===b){$('#reviewError').textContent='请选两个不同的位置。';return}
    const flags=Array.from(new Set($('#flags').value.split(/[，、,\s]+/).filter(Boolean).map(Number)));
    if(flags.some(v=>!Number.isInteger(v)||v<1||v>n)){$('#reviewError').textContent='疑问位置请填 1 至 '+n+'，用逗号分开。';return}
    current.review={state,flags,pairs:state==='yes'?pairs:state==='other'?[[Math.min(a,b),Math.max(a,b)]]:[],memo:$('#memo').value.trim()};
    touch();update();
    if(save)saveDialog();else dialog.close();
  }
  $('#record').onclick=()=>set(false);$('#recordSave').onclick=()=>set(true);
}
function exportImage(){
  const c=canvas(1600,1390),ctx=c.getContext('2d');
  const ink='#183b2c',green='#dcfa86';
  function caption(text,x,y,size=30,bold=false,color=ink,w=1480){
    ctx.font=(bold?'700 ':'400 ')+size+'px "Microsoft YaHei UI",sans-serif';ctx.fillStyle=color;ctx.fillText(text,x,y,w);
  }
  const s=current,info={pairs:W.toOne(suggest().pairs),method:current.mode==='flat'?'纯色':'颜色与纹理'};
  ctx.fillStyle='#fafaf6';ctx.fillRect(0,0,c.width,c.height);
  caption('对一下   /   '+s.title,60,82,48,true,ink,1040);
  caption(new Date().toLocaleString('zh-CN'),1150,75,26,false,ink,398);
  caption(`第 ${activeRound+1} 次 ${project.rounds[activeRound].synthetic?'· 合成示例':''}    ·    ${project.rounds[activeRound].label}    ·    ${info.method}    ·    ${s.photos[0].pos.length} 个位置`,60,137);
  const hits=['yes','other','no'].includes(s.review.state)?s.review.pairs:suggest().pairs;
  s.photos.forEach((p,k)=>{
    const x=60+k*750,y=224,size=730,rc=region(p,1);
    caption(k?'B    待核照片':'A    参照照片',x,195,30,true);
    drawImage(ctx,p,rc,x,y,size,size);
    p.pos.forEach(([u,v],i)=>{
      const a=clamp((u*p.canvas.width-rc[0])/rc[2]*size,19,size-19)+x;
      const b=clamp((v*p.canvas.height-rc[1])/rc[3]*size,19,size-19)+y;
      const active=hits.some(z=>z.includes(i));
      const rad=active?23:s.photos[0].pos.length>60?12:16;
      ctx.beginPath();ctx.arc(a,b,rad,0,Math.PI*2);ctx.fillStyle=active?green:'#172922bf';ctx.fill();ctx.strokeStyle=active?ink:'#ffffff';ctx.lineWidth=2;ctx.stroke();
      ctx.textAlign='center';caption(String(i+1),a,b+rad*.37,rad*1.03,true,active?ink:'#fff',rad*1.8);ctx.textAlign='start';
    });
  });
  caption('工具建议　'+(info.pairs.map(t=>t.join(' ↔ ')).join('、')||'暂未找到明确的一对'),60,1020,33);
  caption('人工复核　'+reviewLabel(),60,1090,41,true);
  let line='',y=1150;
  ctx.font='28px "Microsoft YaHei UI",sans-serif';
  for(const ch of [...s.review.memo]){
    if(ch==='\n'||ctx.measureText(line+ch).width>1450){caption(line,60,y,28);y+=40;line='';if(y>1270)break}
    if(ch!=='\n')line+=ch;
  }
  if(y<=1270)caption(line,60,y,28);

  caption(y>1270?'备注较长，请在工作单或表格查看全文。':'人工复核与工具建议分别记录。请对照实物编号。',60,1345,24,false,ink,1100);
  caption('PairCheck '+PairWork.VERSION,1290,1345,24);
  return c;
}
function saveDialog(){
  commit();
  const pop=$('#pop'),n=project.rounds.length;
  const rows=[
    ['work','file','工作单 · 下次接着核对',`含参照和 ${n} 次待核照片、点位与记录。仅自己保管。`],
    ['png','image','本轮核对单 · PNG','含两张照片的局部和标号，说明哪些位置还存疑。'],
    ['csv','down','全部轮次 · CSV','每次一行，列出工具建议、人工结果、备注与背签读数。'],
    ['json','file','全部取样 · JSON','含读数、点位、判断和备注，可编程分析。不含照片。']
  ];
  modal(pop,'保存记录',`<p>第 ${activeRound+1} 次　<b>${safe(reviewLabel())}</b>　<button id="amend" class="textbutton">修改</button></p>
    ${rows.map(([id,ic,title,tip])=>`<button class="saveAs" id="${id}">${icon(ic)}<span><b>${title}</b><small>${tip}</small></span>${icon('down')}</button>`).join('')}
    <p class="fine" id="downloadStatus" role="status">只有第一项能重新打开。表格和取样记录不含照片，也会包含你填的备注。</p>`);
  $('#amend').onclick=()=>reviewDialog();
  const actions=$$('.saveAs',pop),state=$('#downloadStatus');
  for(const btn of actions)btn.onclick=async()=>{
    const ext=btn.id;
    actions.forEach(b=>b.disabled=true);$('#amend').disabled=true;
    const snapshot=W.normalize(project);
    const name='paircheck-'+new Date().toISOString().replace(/[^0-9]/g,'').slice(0,14);
    let blob;
    try{
      if(ext==='work'){
        blob=new Blob([JSON.stringify(snapshot)],{type:'application/json'});
        if(blob.size>W.MAX_FILE)throw Error('超过 128 MiB，请拆分轮次。');
      }else if(ext==='png'){
        blob=await new Promise(resolve=>exportImage().toBlob(resolve,'image/png'));
      }else{
        const result=await reportAll(snapshot,j=>state.textContent=`正在重算第 ${j} / ${n} 次…`);
        blob=ext==='csv'?new Blob([W.table(result)],{type:'text/csv;charset=utf-8'}):
          new Blob([JSON.stringify(result,null,2)],{type:'application/json'});
      }
      if(!blob)throw Error('无法生成图片。');
      const file=name+(ext==='work'?'.paircheck.json':'.'+ext);
      downloadObject(blob,file);
      if(ext==='work'){dirty=false;renderRounds()}
      state.textContent='请在下载列表确认文件已保存　'+file;
    }catch(err){state.textContent='未能保存 · '+err.message}
    finally{
      actions.forEach(b=>b.disabled=false);if($('#amend'))$('#amend').disabled=false;
    }
  };
}
