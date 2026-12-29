"use strict";
const $=id=>document.getElementById(id);
const shell=document.documentElement.cloneNode(true);
const initial=JSON.parse($("payload").textContent);
const online=Array.isArray(initial.engines);
const token=online?location.hash.slice(1):"";
const names={spacing:"文字间距",stream:"Camelot Stream",dual:"原文与图像对读",ocr:"只读图像"};
const tips={spacing:"只按空白分格，适合规整、可选择文字的表格。",stream:"先试可选择文字的表格。多层表头可能被拆开。",dual:"同一套格子，两种读法。差异会标出，相同也可能错位。",ocr:"适合没有文字层的扫描表。只用一次图像识别，请逐项核对。"};
const norm=s=>String(s).normalize("NFKC").replaceAll("−","-").replace(/\s+/g,"");
const opts=["l","t","r","b"];
let item,meta,drawBox,anchor,held,docName;
let id,byId,refs,refMode,dirty=false,busy=false,toastTimer;
const record=()=>item.record;
const source=()=>record().source;
const current=()=>byId.get(id);
const pick=()=>record().picks.find(p=>p.id===id);
const node=(tag,txt)=>{const el=document.createElement(tag);el.textContent=txt;return el;};
function note(txt,error=false,sticky=false){
  clearTimeout(toastTimer);
  $("message").classList.toggle("error",error);
  $("message").hidden=!txt;
  $("message").textContent=txt;
  if(!sticky)toastTimer=setTimeout(()=>$("message").hidden=true,error?6700:3000);
}
function stage(s){
  for(const k of ["start","frame","review","done"])$(k).hidden=k!==s;
  $("back").hidden=!online||s!=="review";
  $("choose").hidden=!online||!["review","frame"].includes(s);
  $("stop").hidden=!online||s==="done";
  $("mode").textContent=online?"仅本机":"离线复核";
  window.scrollTo(0,0);
}
async function request(route,body={},msg="正在读取…"){
  if(busy)return;
  busy=true;document.body.classList.add("busy");
  note(msg,false,true);
  try{
    const r=await fetch("/"+route,{method:"POST",headers:{"X-Session":token},
      body:body instanceof File?body:JSON.stringify(body),credentials:"omit",cache:"no-store"});
    const data=await r.json();
    if(!r.ok)throw Error(data.error||"无法完成操作。");
    note("");
    return data;
  }catch(e){note(e instanceof TypeError?"本机服务未响应，请检查启动窗口。":e.message,true);}
  finally{busy=false;document.body.classList.remove("busy");}
}
function clearReview(){
  dirty=false;item=null;byId=null;id=null;
  $("pic").removeAttribute("src");
  for(const k of ["map","list","rows","cols","raw","sha","position","source","warning"])$(k).replaceChildren();
  for(const k of ["value","row","column","note"])$(k).value="";
}
function discard(){
  return !(dirty||item?.record.picks.length)||confirm("切换后会清空本次选择。需要保留时请先另存复核页。继续吗？");
}
function setBox(rect){
  drawBox=rect;
  const mark=$("rectangle");
  mark.hidden=!rect;
  opts.forEach((k,i)=>$(k).value=rect?rect[i]:"");
  $("read").disabled=!rect;
  if(!rect){$("cropHelp").textContent="也可展开「调整坐标」手动输入。";return;}
  const [x,y,r,b]=rect,[W,H]=meta.size;
  Object.assign(mark.style,{left:100*x/W+"%",top:100*y/H+"%",width:100*(r-x)/W+"%",height:100*(b-y)/H+"%"});
  $("cropHelp").textContent="选区 "+rect.join(" · ")+" pt";
}
function frame(data,example=false){
  clearReview();meta=data.meta;
  $("filename").textContent=docName;
  $("pages").textContent=meta.pages;
  $("page").value=meta.page;
  $("page").max=meta.pages;
  $("pageImg").src=data.picture;
  $("prev").disabled=meta.page===1;
  $("next").disabled=meta.page===meta.pages;
  held=anchor=null;
  setBox(example?[48,156,552,322]:null);
  stage("frame");
}
function hint(){$("hint").textContent=tips[$("engine").value];}
async function openFile(f){
  if(!f)return;
  if(f.size>120*1024*1024)return note("请选不超过 120 MiB 的文件。",true);
  const data=await request("load",f);
  if(data){docName=f.name;frame(data);}
}
async function jump(n){
  const data=await request("page",{page:n,sha256:meta.sha256});
  if(data)frame(data,docName==="示例 · 原创模拟表");
  else $("page").value=meta.page;
}
function pos(e){
  const box=$("draw").getBoundingClientRect();
  return [(e.clientX-box.left)/box.width,(e.clientY-box.top)/box.height].map((k,i)=>Math.floor(Math.min(1,Math.max(0,k))*meta.size[i]*10)/10);
}
function rect(a,b){return [Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];}
function initFrame(){
  for(const k of initial.engines)$("engine").add(new Option(names[k],k));
  if(!initial.engines.length)note("请先运行安装脚本。",true);
  $("engine").onchange=hint;hint();
  $("open").onclick=()=>$("file").click();
  $("file").onchange=e=>{const f=e.target.files[0];e.target.value="";openFile(f);};
  $("choose").onclick=()=>{if(discard())$("file").click();};
  $("stop").onclick=async()=>{
    if(!discard())return;
    if(await request("stop",{},"正在关闭…")){
      clearReview();meta=null;docName="";
      $("filename").textContent="";$("pageImg").removeAttribute("src");stage("done");
    }
  };
  $("drop").ondragover=e=>{e.preventDefault();$("drop").classList.add("over");};
  $("drop").ondragleave=()=>$("drop").classList.remove("over");
  $("drop").ondrop=e=>{e.preventDefault();$("drop").classList.remove("over");openFile(e.dataTransfer.files[0]);};
  $("example").onclick=async()=>{
    const data=await request("example");
    if(data){
      docName="示例 · 原创模拟表";
      if(initial.engines.includes("dual"))$("engine").value="dual";
      hint();frame(data,true);
    }
  };
  $("back").onclick=()=>{if(discard()){clearReview();stage("frame");}};
  $("prev").onclick=()=>jump(meta.page-1);$("next").onclick=()=>jump(meta.page+1);
  $("page").onchange=()=>jump(Number($("page").value));
  $("page").onkeydown=e=>{if(e.key==="Enter")e.target.blur();};
  $("reset").onclick=()=>{anchor=held=null;setBox(null);};
  opts.forEach(k=>$(k).onchange=()=>{
    if(opts.every(t=>$(t).value!=="")){
      anchor=held=null;setBox(opts.map(t=>Number($(t).value)));
    } else {drawBox=null;$("read").disabled=true;$("rectangle").hidden=true;}
  });
  $("draw").onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    $("draw").setPointerCapture(e.pointerId);held=pos(e);
  };
  $("draw").onpointercancel=()=>{held=null;};
  $("draw").onpointermove=e=>{if(held&&e.isPrimary&&e.buttons)setBox(rect(anchor||held,pos(e)));};
  $("draw").onpointerup=e=>{
    if(!held||!e.isPrimary)return;
    const p=pos(e);
    if(!anchor&&Math.hypot(p[0]-held[0],p[1]-held[1])<4){
      anchor=p;setBox(null);$("cropHelp").textContent="已定第一个角，请点对角。";
      note("再点一下对角即可框选。");
    }else{setBox(rect(anchor||held,p));anchor=null;}
    held=null;
  };
  $("read").onclick=async()=>{
    if(!drawBox)return note("请先在原页上框一张表。",true);
    const data=await request("extract",{page:meta.page,box:drawBox,engine:$("engine").value,sha256:meta.sha256},"正在按位置读取原表…");
    if(data){
      data.example=docName==="示例 · 原创模拟表";
      begin(data);
    }
  };
  stage("start");
}
function labels(c){
  const left=record().cells.filter(v=>v.row<=c.row&&v.row+v.rs>c.row&&v.col<c.col&&v.text.trim()&&v.number===null);
  const above=record().cells.filter(v=>v.col<=c.col&&v.col+v.cs>c.col&&v.row<c.row&&v.text.trim()&&v.number===null);
  return {row_refs:left.slice(-1).map(v=>v.id),column_refs:above.slice(0,2).map(v=>v.id)};
}
const namesFor=ids=>ids.map(v=>byId.get(v).text.trim()).join(" / ");
function draft(){
  return {id,value:$("value").value,row:$("row").value,column:$("column").value,note:$("note").value,
    row_refs:[...refs.row_refs],column_refs:[...refs.column_refs]};
}
function numericMatches(){
  const v=norm($("value").value);
  return record().cells.filter(c=>v&&[c.text,c.image_text??""].some(t=>norm(t)===v)).map(c=>c.id);
}
function highlight(){
  const same=numericMatches(),tags=refs.row_refs.concat(refs.column_refs);
  const saved=new Set(record().picks.map(p=>p.id));
  for(const b of $("map").children){
    const k=b.dataset.key;
    b.classList.toggle("current",k===id);
    b.classList.toggle("tagged",k!==id&&tags.includes(k));
    b.classList.toggle("matched",k!==id&&same.includes(k));
    b.classList.toggle("selected",k!==id&&saved.has(k));
    b.tabIndex=k===id?0:-1;
  }
  const n=same.filter(k=>k!==id).length;
  $("same").hidden=!n;
  $("same").textContent="另有 "+n+" 格读到同值 · 跳到下一处 →";
  $("instructions").textContent=refMode?("点原图标记"+(refMode==="row"?"行名":"表头")+"，可多选，再点可移除。"):"橙框是引用值，绿框是标签。点另一格可切换。";
  $("refCol").textContent=refMode==="column"?"完成选择":"点选表头";
  $("refRow").textContent=refMode==="row"?"完成选择":"点选行名";
  for(const [k,where] of [["row","rows"],["column","cols"]]){
    const el=$(where);el.replaceChildren();
    for(const ref of refs[k+"_refs"]){
      const remove=node("button",ref+" ×");
      remove.title="移除标签 "+byId.get(ref).text;
      remove.onclick=()=>toggleTag(k,ref);
      el.append(remove);
    }
  }
}
function toggleTag(mode,key){
  if(key===id)return note("请点包含标签的另一个格子。");
  let links=refs[mode+"_refs"];
  const q=links.indexOf(key);
  if(q<0)links.push(key);else links.splice(q,1);
  links.sort((a,b)=>byId.get(a).row-byId.get(b).row||byId.get(a).col-byId.get(b).col);
  $(mode).value=namesFor(links);
  dirty=true;highlight();
}
function select(key,force=false){
  if(!force&&refMode)return toggleTag(refMode,key);
  if(!force&&id===key)return;
  if(!force&&dirty&&!confirm("这一格的改动还没加入已选。放弃本次改动并切换？"))return;
  id=key;dirty=false;refMode=null;
  const c=current(),old=pick();
  refs=old?{row_refs:[...old.row_refs],column_refs:[...old.column_refs]}:labels(c);
  $("cellNo").textContent=id;
  $("value").value=old?old.value:c.text;
  $("row").value=old?old.row:namesFor(refs.row_refs);
  $("column").value=old?old.column:namesFor(refs.column_refs);
  $("note").value=old?old.note:"";
  $("raw").textContent=(record().engine==="ocr"?"图像  ":"文字  ")+ (c.text||"空白")+(c.image_text!==undefined?"\n图像  "+(c.image_text||"空白"):"");
  $("adopt").hidden=!c.conflict||!c.image_text?.trim();
  const warn=[];
  if(c.conflict)warn.push("两种读法不同。请对照橙框中的原图。");
  if(c.rs>1||c.cs>1)warn.push("这一格跨行或跨列。");
  if(c.number===null)warn.push("如需单个数字，请检查空格、脚注或混入的文字。");
  $("warning").textContent=warn.join(" ");
  $("warning").hidden=!warn.length;
  $("add").textContent=old?"更新这一格":"加入已选";
  $("cancel").textContent=old?"还原已选":"还原";
  $("editHint").textContent=old?"已加入列表。修改后请点「更新这一格」。":"行列名是候选。核对表头和单位后，再加入列表。";
  $("position").textContent="PDF 第 "+source().page+" 页，表格 ["+source().box.join(", ")+"]。"+id+" 位于 ["+c.box.join(", ")+"]。左上角为原点，单位 pt。";
  highlight();
}
function scrollCell(){
  const focus=document.querySelector('[data-key="'+id+'"]');
  if(focus)focus.scrollIntoView({block:"nearest",inline:"center"});
}
function createMap(){
  const [x,y,r,b]=source().box,W=r-x,H=b-y;
  const map=$("map");map.replaceChildren();map.className="";
  function pct(k){return (Math.max(0,Math.min(1,k))*100)+"%";}
  for(const c of record().cells){
    const el=document.createElement("button"),[l,t,u,v]=c.box;
    el.dataset.key=c.id;el.setAttribute("aria-label",c.id+" "+(c.text||"空白"));
    el.title=c.id+" · "+(c.text||"空白")+(c.conflict?" / "+c.image_text:"");
    Object.assign(el.style,{left:pct((l-x)/W),right:pct((r-u)/W),top:pct((t-y)/H),bottom:pct((b-v)/H)});
    el.onclick=()=>select(c.id);
    el.onkeydown=e=>{
      const d={ArrowLeft:[-1,0],ArrowRight:[c.cs,0],ArrowUp:[0,-1],ArrowDown:[0,c.rs]}[e.key];
      if(!d)return;
      e.preventDefault();
      const target=record().cells.find(a=>a.row<=c.row+d[1]&&a.row+a.rs>c.row+d[1]&&a.col<=c.col+d[0]&&a.col+a.cs>c.col+d[0]);
      if(!target)return;
      if(!refMode)select(target.id);
      const button=Array.from(map.children).find(b=>b.dataset.key===(refMode?target.id:id));
      button?.focus();
    };
    map.append(el);
  }
}
function updateList(){
  const list=$("list");list.replaceChildren();
  const picks=record().picks;
  $("picks").disabled=!picks.length;
  $("count").textContent=picks.length;
  if(!picks.length)list.append(node("p","点原图中的数字，核对行列后加入这里。"));
  for(const p of picks){
    const line=node("div","");line.className="item";
    const go=node("button",""),remove=node("button","移除");
    go.onclick=()=>{if(!refMode){select(p.id);scrollCell();}else note("请先完成标签选择。");};
    remove.className="link";
    remove.onclick=()=>{
      if(p.id===id&&dirty&&!confirm("移除这条记录和未保存的修改？"))return;
      record().picks=picks.filter(v=>v.id!==p.id);
      updateList();if(p.id===id)select(id,true);else highlight();
    };
    const raw=byId.get(p.id).text;
    const info=node("span",[p.row||"未填行名",p.column||"未填列名"].join(" · "));
    info.append(node("small",[p.id,raw!==p.value?"原读数 "+(raw||"空白"):"",p.note].filter(Boolean).join(" · ")));
    go.append(node("strong",p.value),info);
    line.append(go,remove);list.append(line);
  }
}
function begin(data){
  item=data;
  byId=new Map(record().cells.map(c=>[c.id,c]));
  const example=item.example&&source().page===2;
  $("source").textContent=(item.example?"模拟表 · ":"")+"PDF 第 "+source().page+" 页   /   "+names[record().engine];
  $("title").textContent=example?"Live 这一列，63.8 还是 83.8？":"把数字和出处放在一起";
  $("task").textContent=example?"看 Rewrite 行的右侧。原图和复制出来的数字可能不同。":"点原图里的数，核对行名、列名和实验条件。";
  $("sha").textContent="文件 SHA-256  "+source().sha256;
  $("pic").src=item.picture;
  $("paper").className="surface";$("zoom").textContent="放大";
  $("zoom").setAttribute("aria-pressed","false");$("toggle").setAttribute("aria-pressed","false");
  $("toggle").textContent="显示格线";
  createMap();
  const cells=record().cells;
  const first=cells.find(c=>c.conflict&&c.number!==null)||cells.find(c=>c.number!==null)||cells[0];
  select(byId.has(item.active)?item.active:(example&&byId.has("R4C4")?"R4C4":first.id),true);
  updateList();stage("review");
}
function download(name,content,type){
  const u=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement("a");a.download=name;a.href=u;document.body.append(a);
  a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);
  note("已请求保存 "+name+"，请在浏览器下载中查看。");
}
function csv(rows){
  function quote(v){
    let x=String(v);
    if(/^[=+\-@＝＋－＠]/.test(x.trimStart())&&!/^[+\-](?:\d+(\.\d+)?|\.\d+)%?$/.test(x.trimStart()))x="'"+x;
    return '"'+x.replaceAll('"','""')+'"';
  }
  return "\ufeff"+rows.map(r=>r.map(quote).join(",")).join("\r\n")+"\r\n";
}
function clean(){
  if(dirty){note("请先加入或更新这一格，也可点「还原」放弃修改。",true);return false;}
  return true;
}
function prefix(){return "tableback-p"+source().page+"-"+source().sha256.slice(0,8);}
$("same").onclick=()=>{
  const same=numericMatches(),index=same.indexOf(id);
  refMode=null;select(same[(index+1)%same.length]);scrollCell();
};
$("toggle").onclick=()=>{
  const yes=$("map").classList.toggle("lines");
  $("toggle").textContent=yes?"隐藏格线":"显示格线";$("toggle").setAttribute("aria-pressed",String(yes));
};
$("zoom").onclick=()=>{
  const yes=$("paper").classList.toggle("large");
  $("zoom").textContent=yes?"适应宽度":"放大";$("zoom").setAttribute("aria-pressed",String(yes));scrollCell();
};
for(const [key,mode] of [["refRow","row"],["refCol","column"]]){
  $(key).onclick=()=>{
    refMode=refMode===mode?null:mode;highlight();
    if(refMode){$("viewport").scrollIntoView({block:"nearest"});note("点标签，可多选。再点「完成选择」。");}else note("");
  };
}
for(const k of ["value","row","column","note"])$(k).oninput=()=>{dirty=true;if(k==="value")highlight();};
$("adopt").onclick=()=>{$("value").value=current().image_text;dirty=true;highlight();};
$("undo").onclick=()=>{$("value").value=current().text;dirty=true;highlight();};
$("cancel").onclick=()=>select(id,true);
$("add").onclick=()=>{
  const p=draft();
  if(!p.value.trim())return note("请先填入引用值。",true);
  const old=pick();
  if(old)Object.assign(old,p);else record().picks.push(p);
  select(id,true);updateList();note("已保留 "+id+"。另存复核页即可下次接着看。");
};
$("save").onclick=()=>{
  if(!clean())return;
  const copy=shell.cloneNode(true);
  copy.querySelector("#payload").textContent=JSON.stringify({record:record(),picture:item.picture,active:id,example:item.example===true})
    .replaceAll("<","\\u003c").replaceAll(">","\\u003e").replaceAll("&","\\u0026");
  download(prefix()+".html","<!doctype html>\n"+copy.outerHTML,"text/html;charset=utf-8");
};
$("json").onclick=()=>{if(clean())download(prefix()+".json",JSON.stringify(record(),null,2),"application/json");};
$("matrix").onclick=()=>{
  const cells=record().cells;
  const m=Math.max(...cells.map(c=>c.row+c.rs)),n=Math.max(...cells.map(c=>c.col+c.cs));
  if(m*n>120000)return note("矩阵过大，请减小选区。",true);
  const rows=Array.from({length:m},()=>Array(n).fill(""));
  cells.forEach(c=>rows[c.row][c.col]=c.text);
  download(prefix()+"-raw.csv",csv(rows),"text/csv;charset=utf-8");
};
$("picks").onclick=()=>{
  if(!clean())return;
  const rows=[["pdf_sha256","page","engine","crop_pt","id","cell_pt","original","image_text","value","row","column","note","row_refs","column_refs"]];
  for(const p of record().picks){
    const c=byId.get(p.id);
    rows.push([source().sha256,source().page,record().engine,source().box.join(" "),p.id,c.box.join(" "),c.text,c.image_text??"",p.value,p.row,p.column,p.note,p.row_refs.join(" "),p.column_refs.join(" ")]);
  }
  download(prefix()+"-selected.csv",csv(rows),"text/csv;charset=utf-8");
};
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue="";}});
if(online)initFrame();else begin(initial);
