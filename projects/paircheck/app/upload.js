'use strict';
function beginUpload(action) {
  const el=$('#setup'),reuse=action!=='new';
  let mode=reuse?current.mode:'flat',layout=reuse?current.layout:'grid',side=action==='retake'?1:0,zoom=1;
  const temp=[0,1].map(i=>{
    const p=reuse&&(action!=='retake'||i===0)?current.photos[i]:null;
    return {p,points:p?(layout==='grid'?p.corners:p.pos).map(x=>x.slice()):[],initial:p?.radius??null,scale:100,token:0};
  });
  modal(el,action==='new'?'用我的照片':action==='edit'?'调整取样点':'换一张待核照片',`
   <div class="setupGrid">
    <section class="stage">
      <div class="setupTop">
       <div class="switch"><button id="edit0">A 参照</button><button id="edit1">B 待核</button></div>
       <div class="zoom"><button id="minus" aria-label="缩小">${icon('minus')}</button><button id="fit">适应</button><button id="plus" aria-label="放大">${icon('plus')}</button></div>
      </div>
      <div id="stageWrap" tabindex="0"><div id="paper"><canvas id="base"></canvas><div id="dots"></div></div>
       <button id="empty">${icon('image')}<span>选择参照照片</span><small>JPG、PNG 或 WebP</small></button></div>
      <div class="stageFoot"><span id="guide"></span><button id="undo" class="plain">撤一步</button><button class="plain" id="clear">重标</button></div>
    </section>
    <section class="tools">
      <label id="nameField" ${reuse?'hidden':''}>工作单名称<input id="newName" type="text" maxlength="80" placeholder="如 材料课 · B 盘"></label>
      <h3>两张照片</h3>
      <div class="filefields">${['参照','待核'].map((txt,i)=>`<button class="choose" id="choose${i}">${icon('plus')}<span>选择${txt}</span></button><input type="file" hidden accept="image/jpeg,image/png,image/webp,image/bmp" id="file${i}">`).join('')}</div>
      <h3>按位置标记</h3>
      <div class="switch"><button id="grid">规则格子</button><button id="free">逐个点</button></div>
      <div id="dims"><label>行<input id="rows" type="number" min="2" max="72" value="${reuse?current.rows:4}"></label>
        <label>列<input id="cols" type="number" min="2" max="72" value="${reuse?current.cols:6}"></label></div>
      <p id="where"></p>
      <div class="sampling"><label for="range">取样大小 <output id="scale"></output></label><input type="range" min="35" max="200" step="5" id="range"></div>
      <div class="switch"><button id="flat">纯色</button><button id="pattern">颜色与纹理</button></div>
      <p id="trouble" role="status"></p>
      <button id="process" class="primary">${icon('scan')}开始核对</button>
      <p class="fine">照片留在本机。点关闭会放弃这次标记。</p>
    </section>
   </div>`);
  $('#choose0').disabled=reuse;
  $('#choose1').disabled=action==='edit';
  if(action==='edit')$('.filefields').hidden=true;
  if(action==='edit')$('.tools h3').textContent='重标会另存一轮，原记录保留';
  if(action==='retake')$('.tools h3').textContent='沿用参照，追加一次复拍';
  const src=()=>temp[side],area=$('#stageWrap'),paper=$('#paper'),dots=$('#dots');
  function points(t) {
    if(layout==='free')return t.points;
    return grid(t.points,+$('#rows').value,+$('#cols').value);
  }
  function compute(t) {
    if(!t.p)throw Error('先选择两张照片。');
    const pos=points(t);
    if(pos.length<4)throw Error('两张照片各点至少四个位置。');
    const auto=automatic(t.p,pos);
    return {pos,radius:(t.initial||auto)*t.scale/100};
  }
  function issue(){
    try{
      const a=compute(temp[0]),b=compute(temp[1]);
      if(a.pos.length!==b.pos.length)return '两图点数还不一样。请按同一空间顺序点。';
      return '';
    }catch(e){return e.message}
  }
  function updateMarks(){
    const t=src(),m=t.points.length;
    dots.replaceChildren();
    $('#dims').hidden=layout!=='grid';
    for(const id of ['grid','free','flat','pattern'])$('#'+id).setAttribute('aria-pressed',id===layout||id===mode);
    $('#undo').disabled=$('#clear').disabled=!m;
    $('#range').value=t.scale;$('#scale').textContent=t.scale+'%';
    $('#where').textContent=layout==='grid'?'按左上 → 右上 → 右下 → 左下，点四个角格的中心。其余格子会自动排好。':'先定位置的顺序，如从左到右。两张图都按这个顺序点，别跟着物件走。至少 4 处。';
    $('#guide').textContent=!t.p?'可拖入照片':layout==='grid'?(m===4?'检查各点是否落在格心':'请点'+['左上','右上','右下','左下'][m]+'角格中心'):'请点第 '+(m+1)+' 处';
    const problem=issue();$('#trouble').textContent=problem;
    let ready=false;
    try{compute(t);ready=true}catch{}
    $('#process').disabled=temp.some(v=>v.pending);
    const next=problem&&ready&&(!temp[1-side].p||temp[1-side].points.length<4);
    $('#process').innerHTML=next?'去标另一张 '+icon('arrow'):icon('scan')+'开始核对';
    $('#process').onclick=()=>{
      if(next){activate(1-side);return}
      if(problem){$('#trouble').classList.add('warn');return}
      const photos=temp.map(t=>({...t.p,...compute(t),corners:layout==='grid'?t.points:undefined}));
      const cfg={type:layout};
      if(layout==='grid'){cfg.rows=+$('#rows').value;cfg.cols=+$('#cols').value}
      photos.forEach((p,i)=>cfg[i?'target':'reference']={...(layout==='grid'?{corners:p.corners}:{points:p.pos}),radius:p.radius});
      try{
        acceptUpload(action,photos,cfg,mode,$('#newName').value);
        el.close();
      }catch(e){$('#trouble').textContent=e.message}
    };
    temp.forEach((a,i)=>{
      $('#choose'+i+' span').textContent=(a.p?'换':'选择')+['参照','待核'][i];
      const b=$('#edit'+i);b.textContent=['A 参照','B 待核'][i]+(a.p?' · '+a.points.length:'');b.setAttribute('aria-pressed',i===side);
    });
    if(!t.p)return;
    let all=t.points,r=0;
    try{const info=compute(t);all=info.pos;r=info.radius*Math.min(paper.clientHeight,paper.clientWidth)*(mode==='pattern'?3:1)}catch{}
    all.forEach(([x,y],i)=>{
      const dot=document.createElement('div');
      dot.className='editdot';dot.style.cssText=`left:${100*x}%;top:${100*y}%;width:${2*r}px;height:${2*r}px;`;
      dot.innerHTML=`<span>${i+1}</span>`;dots.append(dot);
    });
  }
  function fit(center=[.5,.5]){
    const p=src().p;
    $('#empty').hidden=!!p;paper.hidden=!p;
    $('#empty span').textContent='选择'+['参照','待核'][side]+'照片';
    if(p){
      const c=p.canvas,ratio=Math.min(area.clientWidth/c.width,area.clientHeight/c.height)*zoom;
      paper.style.width=c.width*ratio+'px';paper.style.height=c.height*ratio+'px';
      area.scrollLeft=paper.clientWidth*center[0]-area.clientWidth/2;
      area.scrollTop=paper.clientHeight*center[1]-area.clientHeight/2;
    }
    $('#minus').disabled=!p||zoom<=1;$('#plus').disabled=!p||zoom>=10;
    updateMarks();
  }
  function activate(i){
    side=i;zoom=1;
    if(src().p){
      const c=src().p.canvas,f=Math.min(1,2400/Math.max(c.width,c.height));
      const b=$('#base');b.width=Math.round(c.width*f);b.height=Math.round(c.height*f);
      b.getContext('2d').drawImage(c,0,0,b.width,b.height);
    }
    fit();
  }
  async function fileAt(i,file){
    if(!file||action==='edit'||(reuse&&i===0))return;
    const t=temp[i],id=++t.token;t.pending=true;$('#process').disabled=true;
    const url=URL.createObjectURL(file);$('#trouble').textContent='读取照片中…';
    try{
      if(!/\.(jpe?g|png|webp|bmp)$/i.test(file.name)&&!/^image\/(jpeg|png|webp|bmp)$/.test(file.type))throw Error('请选 JPG、PNG 或 WebP 图片。');
      const p=await decode(url);
      if(id!==t.token||!el.open)return;
      t.p=p;t.points=[];t.initial=null;t.scale=100;activate(i);
    }catch(e){if(el.open){$('#trouble').textContent=e.message;$('#trouble').classList.add('warn')}}
    finally{URL.revokeObjectURL(url);if(id===t.token)t.pending=false;if(el.open&&$('#process'))$('#process').disabled=temp.some(v=>v.pending)}
  }
  for(const i of [0,1]){
    $('#edit'+i).onclick=()=>activate(i);
    $('#choose'+i).onclick=()=>$('#file'+i).click();
    $('#file'+i).onchange=e=>{fileAt(i,e.target.files[0]);e.target.value=''};
  }
  $('#empty').onclick=()=>$('#file'+side).click();
  area.ondragover=e=>e.preventDefault();
  area.ondrop=e=>{e.preventDefault();const f=e.dataTransfer.files;if(action==='retake')fileAt(1,f[0]);else if(f.length>=2){fileAt(0,f[0]);fileAt(1,f[1])}else fileAt(side,f[0])};
  paper.onclick=e=>{
    const t=src(),rect=paper.getBoundingClientRect();
    if(layout==='grid'&&t.points.length===4){$('#guide').textContent='先撤一步或点「重标」';return}
    if(t.points.length>=144)return;
    t.points.push([clamp((e.clientX-rect.left)/rect.width,0,1),clamp((e.clientY-rect.top)/rect.height,0,1)]);
    t.initial=null;updateMarks();
  };
  $('#undo').onclick=()=>{src().points.pop();src().initial=null;updateMarks()};
  $('#clear').onclick=()=>{src().points=[];src().initial=null;updateMarks()};
  for(const id of ['grid','free'])$('#'+id).onclick=()=>{
    if(layout===id)return;
    if(temp.some(t=>t.points.length)&&!confirm('更改版面会清空两张图的标记。继续吗？'))return;
    layout=id;temp.forEach(t=>{t.points=[];t.initial=null});updateMarks();
  };
  for(const id of ['flat','pattern'])$('#'+id).onclick=()=>{mode=id;updateMarks()};
  for(const id of ['rows','cols'])$('#'+id).oninput=()=>{temp.forEach(t=>t.initial=null);updateMarks()};
  $('#range').oninput=e=>{src().scale=+e.target.value;updateMarks()};
  for(const id of ['minus','plus','fit'])$('#'+id).onclick=()=>{
    const xy=[(area.scrollLeft+area.clientWidth/2)/Math.max(area.clientWidth,paper.clientWidth),(area.scrollTop+area.clientHeight/2)/Math.max(area.clientHeight,paper.clientHeight)];
    zoom=id==='fit'?1:clamp(zoom*(id==='plus'?1.65:1/1.65),1,10);fit(xy);
  };
  const ro=new ResizeObserver(()=>fit());ro.observe(area);
  el.onclose=()=>{ro.disconnect();temp.forEach(t=>{t.token++;t.p=null});el.replaceChildren()};
  activate(side);
}
