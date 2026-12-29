/* A single project owns its reference. Every round keeps the check photograph,
 * sampling geometry, open questions, manual judgement and any back-label checks. */
'use strict';
const W=PairWork;
let project=null,activeRound=-1,dirty=false,busy=false;
function warning(error){
  const d=$('#pop');
  modal(d,'这次没有替换工作单',`<p>${safe(error.message)}</p><p class="fine">请检查文件类型、照片大小和点位。可恢复文件以 .paircheck.json 结尾。</p>`);
}
function loading(on) {
  busy=on;
  $('#loading').hidden=!on;
  if(on)$('#loading').textContent='正在本机读取照片…';
  $('#workspace').inert=on;$('#rounds').inert=on;$('#further').inert=on;
  for(const id of ['openWork','new','save'])$('#'+id).disabled=on||id==='save'&&!project;
}
function fresh(photo){
  const c=photo.canvas;
  return {width:c.width,height:c.height,png:c.toDataURL('image/png').split(',')[1]};
}
function generated(id,which){
  const pixels=PairSamples.synth(id,which), c=canvas(pixels.width,pixels.height);
  const ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.putImageData(new ImageData(pixels.data,pixels.width,pixels.height),0,0);
  return {canvas:c,read:(x,y,w,h)=>ctx.getImageData(x,y,w,h).data};
}
async function restorePhoto(p){
  const photo=await decode('data:image/png;base64,'+p.png);
  if(photo.canvas.width!==p.width||photo.canvas.height!==p.height)
    throw Error('工作单中的照片实际尺寸不同，未套用点位。');
  return photo;
}
function normalizedRound(r){
  return {state:r.state,pairs:W.toZero(r.pairs),memo:r.memo,flags:r.flags.slice()};
}
function inferDetails(info,j,raw,example){
  const r=info.rounds[j],grid=r.layout.type==='grid';
  const photos=raw.map((photo,i)=>W.photoWithMarks(photo,r.layout,i?'target':'reference'));
  const description=r.reused?'沿用上张点位，请先检查取样框是否偏移。':example?catalog[example][3]:
    (grid?`${r.layout.rows} 行 × ${r.layout.cols} 列，按从左往右、从上到下编号。`:'按点选顺序编号。同一编号应指向同一个位置。');
  return {title:info.name,source:(example||r.synthetic)?'原创合成示例':`第 ${j+1} 次核对`,id:example,
    photos,mode:r.mode,layout:r.layout.type,rows:r.layout.rows??4,cols:r.layout.cols??6,description,
    limit:r.lookup.limit,known:W.toZero(r.lookup.known),review:normalizedRound(r.review),result:analysis(photos)};
}
function change(info,j,photos,example,changed){
  const view=inferDetails(info,j,photos,example);
  project=info;activeRound=j;dirty=changed;
  present(view);renderRounds();
}
function commit(){
  if(!project)return;
  const r=project.rounds[activeRound];
  r.review=W.review({...current.review,pairs:W.toOne(current.review.pairs)},current.photos[0].pos.length);
  r.mode=current.mode;
  r.lookup={limit:current.limit,known:W.toOne(current.known)};
}
function touch(){
  dirty=true;commit();renderRounds();
}
function allowExit(){
  return !dirty||confirm('当前修改尚未下载。打开其他工作会离开本单，仍要继续吗？');
}
function timeLabel(){
  const t=new Date();
  return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')} ${t.toTimeString().slice(0,5)}`;
}
async function example(id) {
  if(busy||!allowExit())return;
  if(!Object.hasOwn(catalog,id))id='cloth';
  loading(true);
  try{
    const photos=[generated(id,0),generated(id,1)];
    const info=W.normalize({format:'paircheck/work-1',name:catalog[id][0],reference:fresh(photos[0]),
      rounds:[{label:'合成样片',synthetic:true,mode:catalog[id][2],layout:PairSamples.layout(),target:fresh(photos[1])}]});
    change(info,0,photos,id,false);
  }catch(e){warning(e)}
  finally{loading(false);window.__ready=true}
}
function acceptUpload(action,photos,layout,mode,newName){
  const snapshot={label:timeLabel(),target:fresh(photos[1]),layout,mode};
  const isNew=action==='new';
  let info;
  if(isNew){
    info={format:'paircheck/work-1',name:newName.trim()||'我的样品板',reference:fresh(photos[0]),rounds:[snapshot]};
  }else{
    commit();
    if(project.rounds.length>=60)throw Error('已经有 60 次记录。请保存并新建工作单。');
    info={...project,rounds:[...project.rounds,snapshot]};
    if(project.rounds[activeRound].synthetic&&action==='retake')snapshot.label+=' · 合成参照';
    if(action==='edit'){
      snapshot.label+=' · 重标';snapshot.synthetic=project.rounds[activeRound].synthetic;
      snapshot.target=project.rounds[activeRound].target;
    }
  }
  const size=info.reference.png.length+info.rounds.reduce((s,r)=>s+r.target.png.length+26000,0);
  if(size>W.MAX_FILE)throw Error('工作单即将超过 128 MiB。请先保存当前进度，另起一单。');
  info=W.normalize(info);
  change(info,info.rounds.length-1,photos,null,true);
}
async function activateRound(j) {
  if(busy||j===activeRound)return;
  loading(true);
  try{
    commit();
    const photos=[current.photos[0],await restorePhoto(project.rounds[j].target)];
    change(project,j,photos,null,dirty);
  }catch(e){warning(e);renderRounds()}
  finally{loading(false)}
}
function renderRounds(){
  $('#rounds').hidden=false;
  $('#rename').textContent=(dirty?'待存 · ':'')+'改名称';
  const t=$('#timeline');
  const count=project.rounds.length;
  t.innerHTML=`<select id="roundSelect" aria-label="选择核对轮次">${project.rounds.map((r,i)=>
    `<option value="${i}">${i+1} / ${count}　${safe(r.label||'核对')} · ${W.LABEL[r.review.state]}${r.review.flags.length?' · '+r.review.flags.length+' 处疑问':''}</option>`).join('')}</select>`;
  $('#roundSelect').value=String(activeRound);
  $('#roundSelect').onchange=e=>activateRound(+e.target.value);
  $('#again').disabled=count>=60;
  $('#align').textContent='调整取样点';
  $('#align').insertAdjacentHTML('afterbegin',icon('corners'));
}
$('#again').onclick=()=>beginUpload('retake');
$('#rename').onclick=()=>{
  const d=$('#pop');
  modal(d,'名称与批次',`<div class="rename"><label>工作单名称<input id="jobName" maxlength="80" type="text" value="${safe(project.name)}"></label>
    <label>本轮记录<input id="roundName" maxlength="60" type="text" value="${safe(project.rounds[activeRound].label)}"></label>
    <button id="renameDone" class="primary">应用名称</button></div>`);
  $('#renameDone').onclick=()=>{
    const title=$('#jobName').value.trim();
    if(!title){$('#jobName').focus();return}
    current.title=project.name=title;$('#title').textContent=title;
    project.rounds[activeRound].label=$('#roundName').value.trim();d.close();touch();
  };
};
$('#openWork').onclick=()=>$('#inputWork').click();
$('#inputWork').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';
  if(!f||busy||!allowExit())return;
  loading(true);
  try{
    if(f.size>W.MAX_FILE)throw Error('工作单超过 128 MiB，请拆分。');
    let plain;
    try{plain=JSON.parse(await f.text())}catch{throw Error('无效的 JSON 文件。请选择完整工作单。')}
    const info=W.normalize(plain),j=info.rounds.length-1;
    const ref=await restorePhoto(info.reference);
    for(const r of info.rounds){
      W.photoWithMarks(ref,r.layout,'reference');
      W.photoWithMarks({canvas:r.target},r.layout,'target');
    }
    change(info,j,[ref,await restorePhoto(info.rounds[j].target)],null,false);
    toast('已恢复 '+info.rounds.length+' 次核对。当前显示最后一次。');
  }catch(error){warning(error)}
  finally{loading(false)}
};
function downloadObject(blob,name){
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=name;a.hidden=true;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),45000);
}
async function reportAll(info,onStep){
  const ref=await restorePhoto(info.reference);
  const rounds=[];
  for(let i=0;i<info.rounds.length;i++){
    onStep(i+1);
    const r=info.rounds[i],pair=[ref,await restorePhoto(r.target)];
    const photos=pair.map((v,k)=>W.photoWithMarks(v,r.layout,k?'target':'reference'));
    rounds.push(W.inspect(info,i,photos));
  }
  return {format:'paircheck/report-1',engine:W.VERSION,name:info.name,rounds};
}
