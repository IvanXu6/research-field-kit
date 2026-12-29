'use strict';
(()=>{
 const $=id=>document.getElementById(id), c=(el,sel)=>el.querySelector(sel);
 const {samples,layers,photos,raw}=window.SAMPLES;
 const esc=s=>String(s??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
 const icon=v=>'<'+'svg aria-hidden="true"><use href="#'+v+'"/></svg>';
 const attr=(k,v)=>k+'="'+esc(v)+'" ';
 const num=n=>n.toLocaleString('zh-CN'),pct=x=>(x*100).toFixed(2)+'%';
 const tag=i=>String.fromCharCode(65+i);
 const best=s=>s?.length?s.indexOf(Math.max(...s)):-1;
 const pos=(a,n)=>n===0?'':(100*a/n)+'%';
 const stack=$('stack'),photo=$('photo'),paint=$('paint'),boxesEl=$('rects'),bench=$('bench');
 let screen,version=0,state=null,timer,loading=false,operation=0;
 const isMask=()=>screen==='layers';
 function err(message=''){$('error').textContent=message;$('error').hidden=!message}
 function tell(message){
   clearTimeout(timer);$('toast').textContent=message;$('toast').hidden=false;
   timer=setTimeout(()=>$('toast').hidden=true,3000);
 }
 function show(title,content,wide=false){
   $('dlgTitle').textContent=title;$('dlg').innerHTML=content;
   $('modal').className=wide?'wide':'';
   if(!$('modal').open)$('modal').showModal();
 }
 $('exit').onclick=()=>$('modal').close();
 $('modal').addEventListener('close',()=>{$('dlg').replaceChildren()});
 function bytes(s){
   if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s);
   const str=atob(s),a=new Uint8Array(str.length);
   for(let i=0;i<a.length;i++)a[i]=str.charCodeAt(i);
   return a;
 }
 const from64=a=>new Blob([bytes(a)],{type:'image/png'});
 const imgFor=k=>picture(from64(raw[k]),k);
 async function picture(file,id=null){
   if(!file||file.size>32*1024*1024)throw Error('请选择 32 MB 以内的 PNG、JPEG 或 WebP 静态照片。');
   const b=new Uint8Array(await file.slice(0,12).arrayBuffer());
   const a=String.fromCharCode(...b);
   if(!(a.startsWith('\x89PNG\r\n\x1a\n')||a.startsWith('\xff\xd8')||(a.startsWith('RIFF')&&a.endsWith('WEBP'))))throw Error('请用 PNG、JPEG 或 WebP 图片。');
   let image;
   try{image=await createImageBitmap(file,{colorSpaceConversion:'none',premultiplyAlpha:'none'})}
   catch{throw Error('无法打开图片，请检查原件。')}
   const w=image.width,h=image.height;
   if(!w||!h||w*h>16777216||Math.max(w,h)>8192||Math.min(w,h)<8){image.close();throw Error('请选择长边不超过 8192、总像素不超过 1600 万，且两边至少 8 像素的图片。')}
   const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0);image.close();
   return {w,h,canvas,id};
 }
 const boxCSS=(r,o)=>'left:'+pos(r[0],o.w)+';top:'+pos(r[1],o.h)+';width:'+pos(r[2]-r[0],o.w)+';height:'+pos(r[3]-r[1],o.h);
 function cut(image,rect,w=260,h=175){
   const [l,t,r,b]=rect;
   const cv=document.createElement('canvas');
   cv.width=w;cv.height=h;
   const scale=Math.max((r-l)/w,(b-t)/h)*1.5;
   const u=Math.min(image.w,w*scale),v=Math.min(image.h,h*scale);
   const x=Math.min(image.w-u,Math.max(0,(l+r-u)/2)),y=Math.min(image.h-v,Math.max(0,(t+b-v)/2));
   cv.getContext('2d').drawImage(image.canvas,x,y,u,v,0,0,w,h);
   return '<div class="cut"><img alt="" src="'+cv.toDataURL()+'"><i style="'+boxCSS([l-x,t-y,r-x,b-y],{w:u,h:v})+'"></i></div>';
 }
 function begin(mode){
   screen=mode;err();
   $('goMatch').setAttribute('aria-current',isMask()?'false':'page');
   $('goLayers').setAttribute('aria-current',isMask()?'page':'false');
   $('heading').textContent=isMask()?'新标记盖住了原来的位置吗？':'找出图中相似的一处';
   $('lead').textContent=isMask()?'切换编号，看看两次标注重合在哪里。':'看哪一处的配色最接近参照，点小图检查实物形状。';
   $('upload').querySelector('span').textContent=isMask()?'用我的标记':'用我的图片';
   $('save').disabled=true;
   bench.setAttribute('aria-busy','true');
   return ++version;
 }
 async function example(which){
   const mask=location.hash!=='#match',v=begin(mask?'layers':'match');
   try{
     const item=(mask?layers:samples)[which];const image=await imgFor(item.img);
     let s;
     if(mask){
       const old=await Layers.read(from64(item.old)),now=await Layers.read(from64(item.now));
       const values=Layers.compare(old,now,item.listed);
       if(values.area!==item.audit.a||values.stats.slice(1).some(a=>a.count!==(item.audit.counts[a.id]||0)||a.hit!==(item.audit.overlap[a.id]||0)))throw Error('原件核对失败');
       s={image,old,now,values,id:item.listed,mode:'both'};
     }else{
       const refs=await Promise.all(item.prompts.map(async v=>({...v,image:await imgFor(v.img)})));
       s={image,refs,boxes:item.boxes.map(b=>[...b]),index:item.which};
     }
     if(v!==version)return;
     state={...s,which,item,personal:false};
     if(!mask)chooseRef(item.which,false);
     render();
   }catch(e){if(v===version)err(e.message)}
 }
 function chooseRef(i,repaint=true){
   state.index=i;
   const ref=state.refs[i];
   state.color=Vision.scores(vectors().map(v=>v.hist));state.cls=null;
   state.selected=null;state.focus=best(state.color);state.origin='在本机计算';state.reveal=false;
   if(repaint){version++;render()}
 }
 function render(){
   const s=state,img=s.image;
   bench.setAttribute('aria-busy','false');
   bench.className=(s.personal?'personal ':'')+(isMask()?'mask':'search');
   $('save').disabled=false;
   $('cases').innerHTML=(isMask()?layers:samples).map((a,j)=>'<button data-case="'+j+'" aria-pressed="'+(s.which===j)+'">'+a.name+'</button>').join('');
   $('fileLabel').textContent=s.personal?'我的文件':photos[img.id].source;
   for(const cv of [photo,paint]){cv.width=img.w;cv.height=img.h}
   photo.getContext('2d').drawImage(img.canvas,0,0);
   stack.style.setProperty('--ratio',img.w/img.h);
   $('stage').style.aspectRatio=s.personal?String(img.w/img.h):'1';
   stack.style.width=s.personal?'100%':'';
   stack.style.aspectRatio=img.w+'/'+img.h;
   stack.setAttribute('aria-label',isMask()?'新旧标记对照图':'有 '+(s.boxes||[]).length+' 个候选框的原图');
   boxesEl.replaceChildren();
   if(isMask())maskUI();
   else {refsUI();annotate();review()}
 }
 function refsUI(){
   const s=state;
   const note=s.personal?'在上图拖出参照框，再到待查图片上拖出几个候选框。':'试着换一张参照。颜色相同，形状也一样吗？';
   const example=s.refs.map((z,i)=>'<button class="reference" data-ref="'+i+'" aria-pressed="'+(s.index===i)+'">'+cut(z.image,z.rect,420,185)+'<span>参照 '+(i+1)+'<i></i></span></button>').join('');
   $('left').innerHTML='<div class="cap"><h2>'+(s.personal?'框出参照':'选择参照')+'</h2><small>'+(s.personal?'拖动绘制':s.refs.length+' 张')+'</small></div>'+
    (s.personal?'<div class="ownRef"><canvas id="refImg"></canvas><div id="refBox"></div></div><button class="bare" id="whole">使用整张参照图</button>':'<div class="refList">'+example+'</div>')+
    '<p class="note">'+note+'</p>';
   if(s.personal){
     const r=s.refs[0],cv=$('refImg');cv.width=r.image.w;cv.height=r.image.h;
     cv.getContext('2d').drawImage(r.image.canvas,0,0);
     $('refBox').style.cssText=boxCSS(r.rect,r.image);
     $('whole').onclick=()=>{r.rect=[0,0,r.image.w,r.image.h];refreshOwn()};
     drag(cv.parentElement,r.image,b=>{r.rect=b;refreshOwn()});
   }
 }
 function annotate(){
   const s=state;
   boxesEl.innerHTML=s.boxes.map((r,i)=>'<button class="bbox '+(s.focus===i?'focus':'')+'" data-pick="'+i+'" aria-label="查看候选 '+tag(i)+'" style="'+boxCSS(r,s.image)+'"><span>'+tag(i)+'</span></button>').join('');
   $('under').innerHTML=s.personal?'<span>拖动添加候选框</span><button class="bare" data-back '+(!s.boxes.length?'disabled':'')+'>撤回上一个框</button><button class="bare" data-clear '+(!s.boxes.length?'disabled':'')+'>清空</button>':'<span>待查原图</span><span>'+s.image.w+' × '+s.image.h+'　·　'+s.boxes.length+' 个位置</span>';
 }
 function review(){
   const s=state,r=s.refs[s.index],available=s.boxes.length>0;
   const alg=best(s.cls),col=best(s.color),same=alg===col;
   const rows=s.boxes.map((b,i)=>'<button data-pick="'+i+'" class="choice" aria-pressed="'+(s.focus===i)+'">'+cut(s.image,b,105,88)+'<b>'+tag(i)+'</b><span class="marks">'+(col===i?'<span class="rgb">颜色</span>':'')+(alg===i?'<span class="net">模型</span>':'')+'</span>'+icon('angle')+'</button>').join('');
   const question=alg<0?(available?'已按颜色比较':'等待你框选'):same?'两种方法都选 '+tag(alg):'两种方法选得不同';
   const run='<button id="run" class="run" '+(loading||!available?'disabled':'')+'>'+(loading?'正在本机计算…':!window.RegionReady?'如何启用视觉模型':alg<0?'用视觉模型比较':'在本机重算')+icon('go')+'</button>';
   $('right').innerHTML='<div class="cap"><h2>'+question+'</h2><small>'+esc(s.origin||'')+'</small></div>'+
     (available?'<div class="choices">'+rows+'</div>':'<p class="blank">在待查原图上拖出第一个框。可以连续添加，最多 12 个。</p>')+run+
     '<div class="decision">'+(s.personal?
       '<button class="bare" id="confirm" '+(!available?'disabled':'')+'>记录我的选择'+(available?' '+tag(s.focus):'')+'</button><button class="bare" id="skip">都不像</button>':
       '<button id="reveal" class="bare">'+(s.reveal?'隐藏标注':'看正确位置')+icon('angle')+'</button>')+'</div>'+
     (s.reveal?'<p class="answer">同类标记在 <b>'+r.good.map(tag).join('、')+'</b>。'+(alg<0?(r.good.includes(col)?'颜色这次选对了。':'颜色选到别的形状了。'):r.good.includes(alg)&&r.good.includes(col)?'两种方法都找对了。':r.good.includes(alg)?'这次模型找对了。':r.good.includes(col)?'这次颜色找对了。':'两种方法都漏掉了。')+'</p>':'')+
     (s.personal&&s.selected!==null?'<p class="answer">你的记录　'+(s.selected===-1?'都不像':'选 '+tag(s.selected))+'</p>':'');
   $('insight').textContent=s.personal?'图片留在当前页面。导出只保存框的位置、两种排序和你的决定。':'蓝框是你当前查看的位置。改变候选顺序可能改变平分时的首选。';
   $('run').onclick=compute;
   if(s.personal){
     $('confirm').onclick=()=>{s.selected=s.focus;review()};
     $('skip').onclick=()=>{s.selected=-1;review()};
   }else $('reveal').onclick=()=>{s.reveal=!s.reveal;review()};
 }
 function vector(im,b){
   const ctx=im.canvas.getContext('2d');
   if(!im.pixels)im.pixels=ctx.getImageData(0,0,im.w,im.h);
   return Vision.vector(im.pixels,b);
 }
 function vectors(){
   const s=state,ref=s.refs[s.index];
   return [vector(ref.image,ref.rect),...s.boxes.map(b=>vector(s.image,b))];
 }
 function refreshOwn(){
   const s=state;
   version++;s.origin='';s.cls=null;s.selected=null;
   s.color=s.boxes.length?Vision.scores(vectors().map(v=>v.hist)):[];
   s.focus=best(s.color);render();
 }
 async function compute(){
   if(loading||isMask())return;
   if(!window.RegionReady){show('在本机启用视觉模型','<p>颜色比较已经可用。要加上 DINOv2，请按项目内 MODEL.md 的步骤，使用原始权重和离线运行库生成本地模型文件，再刷新此页。</p><p>需要约 130 MB 的额外空间存放生成的文件。页面不会自行下载。</p>');return}
   const v=version,s=state;
   try{
     err();loading=true;review();
     const z=vectors();
     const cls=await Vision.infer(z.map(v=>v.rgb),(j,n)=>{if(v===version)$('run').textContent='正在比较 '+j+' / '+n});
     if(v!==version)return;
     s.cls=cls;s.color=Vision.scores(z.map(v=>v.hist));s.origin='本机重算';
     tell('已在这台电脑上重新比较');
   }catch(e){if(v===version)err('视觉模型未能运行。请保留 assets 文件夹，使用新版 Edge 或 Chrome。'+e.message)}
   finally{loading=false;if(!isMask()&&state?.refs)review()}
 }
 function drag(el,img,finish){
   let start=null,draft=null;
   el.style.touchAction='none';
   const point=e=>{const r=el.getBoundingClientRect();
     return [Math.round(Math.max(0,Math.min(img.w,(e.clientX-r.left)*img.w/r.width))),Math.round(Math.max(0,Math.min(img.h,(e.clientY-r.top)*img.h/r.height)))]};
   const bounds=q=>[Math.min(q[0],start[0]),Math.min(q[1],start[1]),Math.max(q[0],start[0]),Math.max(q[1],start[1])];
   el.onpointerdown=e=>{
     if(!e.isPrimary||e.button>0||e.target.closest('button'))return;
     start=point(e);el.setPointerCapture(e.pointerId);
     draft=document.createElement('div');draft.className='draft';el.appendChild(draft);
   };
   el.onpointermove=e=>{if(start&&e.isPrimary)draft.style.cssText=boxCSS(bounds(point(e)),img)};
   el.onpointercancel=()=>{start=null;draft?.remove()};
   el.onpointerup=e=>{
     if(!start||!e.isPrimary)return;
     const rect=bounds(point(e));
     start=null;draft.remove();
     if(rect[2]-rect[0]<8||rect[3]-rect[1]<8){tell('请按住并拖出一个更大的框');return}
     finish(rect);
   };
 }
 function maskUI(){
   const s=state,n=s.values,active=n.stats.find(x=>x.id===s.id),v=n.area?active.hit/n.area:0;
   const text=n.area===0?'旧图没有标记':active.count===0?'这个编号没有标记':active.hit===0?'两处完全错开':v<.5?'只覆盖了一小部分':v===1?'完整覆盖旧标记':v===.5?'恰好盖住一半':v>=.99?'几乎覆盖了旧标记':'覆盖了大部分旧标记';
   $('left').innerHTML='<div class="cap"><h2>查看新标记</h2><small>像素数</small></div><div class="layList">'+n.stats.map(a=>'<button data-layer="'+a.id+'" aria-pressed="'+(a.id===s.id)+'"><b>'+(a.id?a.id+' 号':'全部')+'</b>'+(a.id===s.item?.listed?'<small>待核对</small>':'')+'<em>'+num(a.count)+'</em></button>').join('')+'</div><p class="note">'+(s.item?.note||'点选不同的编号，与旧图非零位置比较。两张图必须采用同一坐标系。')+'</p>';
   $('right').innerHTML='<h2>'+text+'</h2><p class="measure">'+(n.area?pct(v):'—')+'</p><span class="helper">旧标记被覆盖的比例</span><div class="meter"><i style="width:'+pos(v,1)+'"></i></div><dl>'+
   [['原来的范围',n.area],['两次重合',active.hit],['旧图独有',n.area-active.hit],['新图独有',active.count-active.hit],['交并比',active.iou===null?'—':pct(active.iou)]].map(([k,q])=>'<div><dt>'+k+'</dt><dd>'+num(q)+'</dd></div>').join('')+'</dl><p class="note">交并比同时考虑漏掉和多画的区域。覆盖率只回答旧位置留下多少。</p>';
   $('under').innerHTML='<div class="legend"><span>仅旧</span><span>重合</span><span>仅新</span></div><div class="mode">'+['both','old','new','off'].map((k,i)=>'<button data-mode="'+k+'" aria-pressed="'+(s.mode===k)+'">'+['叠加','旧','新','原图'][i]+'</button>').join('')+'</div>';
   $('insight').textContent=s.personal?'编号来自原始灰度值，0 为背景。颜色只用于展示。':'自制定位板。原来只圈出一处，新图把几个位置分开编号。';
   const con=paint.getContext('2d');
   con.clearRect(0,0,paint.width,paint.height);
   if(s.mode!=='off')con.putImageData(Layers.overlay(s.old,s.now,s.id,s.mode),0,0);
 }
 function askFiles(){
   const mask=isMask(),fields=mask?['原始照片','旧标记 · 二值 PNG','新标记 · 编号 PNG']:['参照图','待查图片'];
   show(mask?'比较两份标记':'比较自己的图片','<form id="files"><p>'+(mask?'标记请用 8 位单通道灰度 PNG，0 是背景。两张标记须与原图同尺寸。':'两张图都可以用 PNG、JPEG 或 WebP。接下来在图片上按住并拖动，圈出想比较的部分。')+'</p>'+
     fields.map((label,i)=>'<label>'+label+'<input type="file" required accept="'+(mask&&i?'image/png':'image/png,image/jpeg,image/webp')+'"></label>').join('')+
     '<p class="note">只在此页处理。所选文件不会上传，每张至多 32 MB、1600 万像素。</p><p role="alert" id="formError"></p><button class="primary" type="submit">打开图片'+icon('go')+'</button></form>');
   const form=$('files');
   form.onsubmit=async e=>{
     e.preventDefault();
     const n=++operation,files=[...form.querySelectorAll('input')].map(el=>el.files[0]);
     form.querySelector('button').disabled=true;
     try{
       let s;
       if(mask){
         const image=await picture(files[0]),old=await Layers.read(files[1]),now=await Layers.read(files[2]);
         if(image.w!==old.w||image.h!==old.h)throw Error('旧标记尺寸与原图不符。');
         s={image,old,now,values:Layers.compare(old,now),id:0,mode:'both'};
       }else{
         const ref=await picture(files[0]),image=await picture(files[1]);
         if(image.w*image.h+ref.w*ref.h>24000000)throw Error('两张图片合计需要小于 2400 万像素。请先裁去空白。');
         s={image,refs:[{image:ref,rect:[0,0,ref.w,ref.h]}],index:0,boxes:[],color:[],selected:null,focus:-1};
       }
       if(n!==operation||!$('modal').open||mask!==isMask())return;
       $('modal').close();version++;err();state={...s,which:-1,personal:true};render();
       if(!mask)tell('先框参照，再在待查图片上画框');
     }catch(e){form.querySelector('#formError').textContent=e.message;form.querySelector('button').disabled=false}
   };
 }
 function save(){
   if(!state)return;
   const s=state;
   const info=im=>({width:im.w,height:im.h,...(im.id?photos[im.id]:{})});
   const report={tool:'对号',version:1,task:screen,image:info(s.image),origin:s.personal?'local':'generated-example'};
   if(isMask())Object.assign(report,{old_pixels:s.values.area,selected_id:s.id||'all',layers:s.values.stats.map(v=>({...v,id:v.id||'all',coverage:s.values.area?v.hit/s.values.area:null}))});
   else{
     const r=s.refs[s.index];
     Object.assign(report,{reference:info(r.image),reference_rect:r.rect,source:s.origin||'颜色',indexing:'xyxy, zero-based, exclude right and bottom, 25% context per edge',
        model:s.cls?'facebook/dinov2-small, CLS cosine, 224px':null,
        regions:s.boxes.map((rect,i)=>({name:tag(i),rect,color:s.color[i],cls:s.cls?.[i]??null})),
        decision:s.selected===null?null:s.selected===-1?'none':tag(s.selected)});
   }
   const a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}));
   a.href=u;a.download='对号-'+(isMask()?'新旧标记':'相似位置')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),15000);
   tell('已生成核对记录，不含图片像素');
 }
 document.addEventListener('click',e=>{
   const b=e.target.closest('button');
   if(!b||!state||b.disabled||bench.getAttribute('aria-busy')==='true')return;
   const d=b.dataset;
   if('case'in d)return example(+d.case);
   if('ref'in d)return chooseRef(+d.ref);
   if('layer'in d){state.id=+d.layer;state.mode='both';maskUI();return}
   if('mode'in d){state.mode=d.mode;maskUI();return}
   if('pick'in d){
     state.focus=+d.pick;annotate();review();
     if(!e.detail)$('right').querySelector('[data-pick="'+d.pick+'"]')?.focus();
   }
   if('back'in d||'clear'in d){if('clear'in d)state.boxes=[];else state.boxes.pop();refreshOwn()}
 });
 $('expand').onclick=()=>{
   if(!state)return;
   const s=state,img=s.image;
   show(isMask()?'叠图细看':'放大查看','<div id="large"><canvas></canvas><div></div></div>',true);
   const cv=c($('large'),'canvas');cv.width=img.w;cv.height=img.h;
   cv.getContext('2d').drawImage(photo,0,0);cv.getContext('2d').drawImage(paint,0,0);
   if(!isMask())c($('large'),'div').innerHTML=s.boxes.map((r,i)=>'<div class="bbox '+(s.focus===i?'focus':'')+'" style="'+boxCSS(r,img)+'"><span>'+tag(i)+'</span></div>').join('');
 };
 $('upload').onclick=askFiles;$('save').onclick=save;
 $('help').onclick=()=>show('从一块定位板开始','<h3>哪一处沿用了原标记？</h3><p>点「全部」查看旧框留下多少。再点 6 号和 5 号，比较绿色交叠区。选择自己的图片时，两次标记须和底图同尺寸、同方向、同一坐标系，按 8 位灰度 PNG 导出。</p><h3>哪个零件更像？</h3><p>切到「按图查找」。点击参照，再用「看正确位置」检查颜色选出的零件。拖动框选自己的图，选好后记下结果，或者点「都不像」。</p><p class="note">切换任务、样例或刷新前先导出记录。文件只在本机处理。</p>');
 $('sources').onclick=()=>show('计算方法','<h3>标记</h3><p>按原始灰度读编号，0 为背景。旧图只接受一种非零值。用交叠的像素数除以旧图面积得到覆盖率，除以两者的联合面积得到交并比。</p><h3>相似位置</h3><p>每个框向四周各扩展四分之一，比较 RGB 直方图。可选的 DINOv2 使用整块图像的 CLS 向量。若有并列，先画的框排在前面。</p><p>定位板和零件由项目的生成程序绘制。相似度可以帮助找位置，类别和成因需要另行判断。</p>');
 function route(){
   operation++;$('modal').close();
   if(!stack._bound){
     new MutationObserver(()=>{
       if(!state||isMask()||!state.personal){
         stack.style.touchAction='';stack.onpointerdown=stack.onpointermove=stack.onpointercancel=stack.onpointerup=null;
       }else{
         drag(stack,state.image,b=>{
           if(state.boxes.length>=12){tell('最多 12 个候选框');return}
           state.boxes.push(b);refreshOwn();
         });
       }
     }).observe(bench,{attributes:true,attributeFilter:['class']});
     stack._bound=true;
   }
   example(0);
 }
 window.addEventListener('hashchange',route);
 route();
})();
