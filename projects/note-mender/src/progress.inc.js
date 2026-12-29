/* Explicit local progress, separate from the Markdown/ZIP a reader receives.
   All disk input is parsed into a new temporary session first. No automatic storage. */
const SAVE_LIMIT=64*1024*1024;
function safeName(n){return typeof n==='string'&&n.length>0&&n.length<=512&&!/[\/\\\u0000-\u001f]/.test(n);}
function checkProgress(ok){if(!ok)throw Error('无法还原这一份进度。请选完整的原文件。当前稿件保留不变。');}
function base64(a){
  let s='';for(let i=0;i<a.length;i+=24576)s+=btoa(String.fromCharCode(...a.subarray(i,i+24576)));
  return s;
}
async function checksum(s){
  if(!window.crypto?.subtle)throw Error('本机无法检查进度文件，请用 Chrome 或 Edge 打开。');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
async function snapshot(s){
  const size=s.items.reduce((n,it)=>n+(it.asset?.bytes.length||0),0);
  if(size>38*1024*1024)throw Error('这次选的图片合计超过 38 MB。请直接下载副本，或分章节保存。');
  const body={version:1,old:s.old.raw,now:s.now.raw,oldName:s.entry.oldName,newName:s.entry.newName,i:s.i,items:s.items.map(x=>({
    line:x.ref.line,path:x.path,skip:x.skip,mode:x.mode,edited:x.edited,assured:!!x.assured,
    manual:x.manual?.key||null,approved:x.accepted?{key:x.accepted.slotKey,tag:x.accepted.tag}:null,
    asset:x.asset?{name:x.asset.name,data:base64(x.asset.bytes)}:null
  }))};
  const digest=await checksum(JSON.stringify(body));
  const blob=new Blob([JSON.stringify({format:'图归原处',digest,body})],{type:'application/json'});
  if(blob.size>SAVE_LIMIT)throw Error('进度文件较大，请直接下载副本或分章节处理。');
  return {name:P.cleanName(s.entry.newName)+'-补图进度.json',blob};
}
async function decodeProgress(file){
  checkProgress(file.size>0&&file.size<=SAVE_LIMIT);
  let pack;
  try{pack=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));}catch{checkProgress(false);}
  checkProgress(pack?.format==='图归原处'&&pack.body?.version===1&&typeof pack.digest==='string');
  const z=pack.body;
  checkProgress(pack.digest===await checksum(JSON.stringify(z)));
  checkProgress(safeName(z.oldName)&&safeName(z.newName)&&typeof z.old==='string'&&typeof z.now==='string');
  const old=F.parse(z.old),now=F.parse(z.now);
  checkProgress(Array.isArray(z.items)&&z.items.length===old.refs.length&&z.items.length<=300&&Number.isInteger(z.i)&&z.i>=0&&z.i<z.items.length);
  const items=[],assets=[],patches=[],positions=new Map(now.manual.map(g=>[g.key,g]));
  try{
    for(const [index,ref] of old.refs.entries()){
      const x=z.items[index];
      checkProgress(x&&x.line===ref.line&&typeof x.path==='string'&&F.cleanPath(x.path,false)===x.path&&x.path.length<=3100);
      checkProgress(['B','C'].includes(x.mode)&&['skip','edited','assured'].every(k=>typeof x[k]==='boolean'));
      const manual=x.manual===null?null:positions.get(x.manual);
      checkProgress(x.manual===null||!!manual);
      const precheck=F.check(old,now,ref);
      const it={ref,index,manual,skip:x.skip,asset:null,edited:x.edited,path:x.path,assured:x.assured,proof:'',precheck,mode:'B',accepted:null};
      if(x.asset!==null){
        checkProgress(x.asset&&safeName(x.asset.name)&&typeof x.asset.data==='string'&&x.asset.data.length<=27962028);
        const a=atob(x.asset.data);
        const bytes=new Uint8Array(a.length);
        for(let i=0;i<a.length;i++)bytes[i]=a.charCodeAt(i);
        it.asset=await P.readImage(new File([bytes],x.asset.name));assets.push(it.asset);
      }
      if(x.approved!==null){
        checkProgress(x.approved&&typeof x.approved.key==='string'&&!x.skip);
        const replacing=x.approved.key.startsWith('replace@');
        const replace=replacing?precheck.existing:null;
        const gap=replacing?replace:positions.get(x.approved.key);
        checkProgress(!!gap&&(!manual||manual===gap));
        if(replacing)checkProgress(precheck.stop==='present'&&precheck.hits.length===1);
        else checkProgress(precheck.stop!=='present'&&!now.seen.some(f=>f.path===it.path&&!it.asset&&!it.assured));
        const p=it.asset?P.bundlePath(now,it.asset,index):it.path;
        const tag=P.link(replace||ref,p);
        const notes={index,origin:ref,gap,asset:it.asset,replace,forced:!!manual};
        const patch=replace?F.replacePatch(now,replace,tag,notes):F.buildPatch(now,gap,tag,notes);
        checkProgress(patch.slotKey===x.approved.key&&tag===x.approved.tag);
        it.accepted=patch;patches.push(patch);
      }
      items.push(it);
    }
    if(patches.length)P.verified(now,patches);
    return {old,now,entry:{oldName:z.oldName,newName:z.newName},items,i:z.i,semantic:z.items[z.i].mode==='C',
      busy:false,isDemo:false,demo:-1,job:null,embeds:new Map(),version:0,exported:0};
  }catch(e){assets.forEach(revoke);throw e;}
}
async function incomingProgress(file){
  const stamp=modalId;let s;
  alertBox('正在检查进度里的稿件、图片和位置…',true);
  try{s=await decodeProgress(file);}catch{
    if(modalId===stamp)alertBox('这份进度打不开，或内容已变化。当前稿件和选择都还在。');return;
  }
  const discard=()=>s.items.forEach(it=>revoke(it.asset));
  if(stamp!==modalId){discard();return;}
  open('继续处理这份稿件？');
  dropPending=discard;
  const count=s.items.filter(it=>it.accepted).length,skip=s.items.filter(it=>it.skip).length;
  body.append(el('strong','filename',s.entry.newName),el('p','','回到第 '+(s.i+1)+' 张，共 '+s.items.length+' 张。已选 '+count+' 处，跳过 '+skip+' 处。'),
    el('div','notice','继续后会替换当前页面里的选择。请只打开自己保存的进度文件。'));
  const use=btn('恢复进度','solid',()=>{
    dropPending=null;close();stopModel();
    const previous=S;
    try{
      S=s;paint();
      previous.items.forEach(it=>revoke(it.asset));
      if(globalThis.WITH_BGE&&s.semantic&&selectable(current())&&!current().manual&&!current().precheck.stop)useSemantic();
      toast('已恢复第 '+(s.i+1)+' 张，已选 '+count+' 处');
    }catch{
      S=previous;discard();paint();toast('恢复失败。原来的选择仍在。');
    }
  });
  use.id='restoreOK';foot.append(btn('取消','outline',close),use);
}
function loaderButton(){
  const input=fileInput('.json',incomingProgress);input.id='progressFile';body.append(input);
  const choose=btn('读取进度文件','quiet',()=>input.click(),'folder');choose.id='restore';return choose;
}
function progressDialog(){
  open('保存或恢复进度');
  const stamp=modalId;
  const count=edits().length,skip=S.items.filter(x=>x.skip).length;
  body.append(el('p','',S.entry.newName+' · 第 '+(S.i+1)+' 张，已选 '+count+' 处，跳过 '+skip+' 处。'),
    el('div','notice warn','进度文件里有完整的新旧两份稿件、你选的图片和处理记录。文件没有加密，请保存在私人目录。'),
    el('p','sub','下次打开页面，点“读取进度文件”即可接着做。只想带走改好的文章，请用“预览与下载”。'));
  const save=btn('保存进度文件','solid',async()=>{
    save.disabled=true;
    try{
      const f=await snapshot(S);if(modalId!==stamp)return;
      P.download(f);alertBox('已发起下载 · '+f.name+'。确认保存后再关闭页面。',true);
    }catch(e){if(modalId===stamp)alertBox(e.message);}
    finally{save.disabled=false;}
  },'download');
  save.id='saveProgress';foot.append(loaderButton(),save);
}
$('progressFileButton').onclick=progressDialog;
