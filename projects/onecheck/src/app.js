(function(){
'use strict';
const {h,button,icon,$,state:s,paint,origin,notify,fullName,short,portrait}=UI,E=Scene,I=Intent;
const dialog=$('modal'),body=$('mBody'),foot=$('mFoot');
for(const elem of document.querySelectorAll('[data-ico]'))elem.replaceWith(icon(elem.dataset.ico));
let sequence=0,timer=0,lastActive=null,dialogToken=0,waiting=false;
function snack(t){
 const n=$('snack');n.textContent=t;n.hidden=false;clearTimeout(timer);timer=setTimeout(()=>{n.hidden=true;},3600);
}
function feedback(t){$('message').hidden=!t;$('message').textContent=t;}
function open(title){
 ++dialogToken;$('snack').hidden=true;
 if(!dialog.open)lastActive=document.activeElement;
 $('mTitle').textContent=title;body.replaceChildren();foot.replaceChildren();feedback('');
 if(!dialog.open)dialog.showModal();body.scrollTop=0;
}
function close(){
 ++dialogToken;if(dialog.open)dialog.close();
 if(lastActive?.isConnected)lastActive.focus({preventScroll:true});
}
function finish(label,fn){
 const b=button('submitModal','solid',label);b.onclick=fn;foot.append(button('close','outline','返回'),b);
}
function info(title,text){
 open(title);for(const t of text)body.append(h('p','explain',t));
 foot.append(button('close','solid','知道了'));
}
function resize(){
 const field=$('sentence');field.style.height='auto';field.style.height=Math.min(field.scrollHeight,128)+'px';
}
function editText(t){$('sentence').value=t;resize();}
function resetDecision(){s.which='';s.viewOnly=false;s.decision=null;s.actual=null;s.before=false;s.checkName='swap';$('snack').hidden=true;}
function cancelJob(){sequence++;s.pending=false;waiting=false;$('compare').removeAttribute('aria-busy');}
function apply(result,text,focus=true){
 resetDecision();s.caseNote=null;s.ctx=result;
 if(!s.custom){
   const n={一:1,二:2,两:2,三:3,四:4,五:5};
   const chosen=/(?:勾|圈|选|挑|打钩)(?:好|完|了|中)?\s*([一二两三四五1-5])\s*(?:个|人|条|名|位|份|行)/.exec(text)?.[1];
   s.previous=chosen?Number(n[chosen]||chosen):result.k==='stack'?2:undefined;
   s.size=['turn','stack','uncheck'].includes(result.k)?Math.max(2,s.previous||1):2;
 }s.k=result.k;s.prompt=text;s.page=1;s.formEdited=false;editText(text);
 paint(focus);resize();notify($('heading').textContent);
}
async function analyze(t,auto=false){
 const text=t.trim();cancelJob();
 const id=sequence;
 if(text===s.prompt&&s.caseNote&&!auto){s.formEdited=false;paint(true);return;}
 if(!text){snack('先写一句有关名单的需求。');$('sentence').focus();return;}
 const need=globalThis.WITH_BGE&&I.hasHan(text)&&!I.guard(text);
 const warmup=auto;
 let v=null,fallback=false;
 if(need){
   s.pending=true;waiting=!auto;$('compare').setAttribute('aria-busy','true');origin(s);
   if(!auto){$('stage').replaceChildren(h('div','thinking',icon('reset'),h('strong','','正在本机比较这句话…'),button('manualWait','link','直接选动作')));}
   try{
     await LocalHead.prepare(LocalBGE.embed);
     if(id!==sequence)return;
     v=(await LocalBGE.embed([text]))[0];
   }
   catch(e){fallback=true;}
 }
 if(id!==sequence)return;
 s.pending=false;waiting=false;$('compare').removeAttribute('aria-busy');
 const result=Policy.route(text,v);result.fallback=fallback;
 if(warmup){
   s.ctx=result.k===s.k?result:{k:'scope',choice:null,source:'example',fallback};origin(s);
 }else{
   apply(result,text);
   if(fallback)snack('这次未载入语义模型，已用文字规则。可手动换动作。');
 }
}
function samples(){
 open('换一句话试试');
 const list=h('div','scenario-list');
 for(const [k,spec] of Object.entries(E.specs)){
   const b=button('example-'+k,'scenario',h('span','tag',spec.short),h('span','',spec.example),icon('right'));
   list.append(b);
 }
 list.append(button('publicCase','scenario original',h('span','tag','留一处待定'),h('span','','第 2 页只勾到一条。第 1 页怎么办？'),icon('right')));
 body.append(list,h('p','fine','选例子会换回示例名单。所有操作都留在本机。'));
}
function topics(){
 open('你想比较哪个动作？');
 const list=h('div','scenario-list');
 for(const [k,spec] of Object.entries(E.specs)){
   const b=button('topic-'+k,'scenario',h('span','tag',spec.short),h('span','',spec.question),icon('right'));
   list.append(b);
 }
 body.append(list,h('p','fine','这里只换动作，保留原句和当前名单。都不合适时可以返回重写。'));
}
function splitNames(text){return String(text).split(/[\n\r,，、;；\t]+/).map(x=>x.trim()).filter(Boolean);}
function roster(){
 open('换成我的名单');
 const desc=h('p','sub','每行一条，也可用逗号分隔。重名会加编号。最多 60 条，下载时只带编号。');
 const cols=h('div','groups'),draft=s.data;
 const fields=['符合筛选，可选','筛选外','符合筛选，不可选'].map((cap,i)=>{
  const key='names'+i,box=h('textarea','names');box.id=key;box.spellcheck=false;box.setAttribute('maxlength','4000');
  box.placeholder=['D 号，E 号，C 号','F 号','已锁定的记录'][i];
  box.value=draft.filter(x=>i===0?x.match&&!x.locked:i===1?!x.match:x.locked).map(x=>x.name).join('\n');
  const label=h('label','field',h('span','',cap),box);label.htmlFor=key;cols.append(label);return box;
 });
 const num=h('input','digit');num.type='number';num.min='1';num.max='60';num.value=s.size;num.id='newSize';
 const toPage=h('select','digit');toPage.id='newPage';
 const previous=h('input','digit');previous.id='previous';previous.type='number';previous.min=1;previous.max=60;previous.value=s.previous??(s.k==='export'?2:1);
 const withOld=['turn','stack','uncheck','export'].includes(s.k);
 const oldLabel=h('label','inner-field',s.k==='export'?'先勾前':'第一页先勾前',previous,'条');
 const pageLabel=h('label','inner-field','查看第',toPage,'页');
 const row=h('div','options',h('label','inner-field','每页',num,'条'),s.k==='scope'?pageLabel:withOld?oldLabel:null);
 const note=h('p','sub');
 const count=()=>{
  const lists=fields.map(t=>splitNames(t.value)),total=lists[0].length+lists[2].length;
  const pages=Math.min(60,Math.max(1,Math.ceil(total/Math.max(1,Number(num.value)||1)))),p=+(toPage.value||s.page);
  toPage.replaceChildren(...Array.from({length:pages},(_,q)=>new Option(String(q+1),String(q+1))));
  toPage.value=String(Math.min(p,pages));
  note.textContent=lists[0].length+' 条可选 · '+lists[1].length+' 条被筛掉 · '+lists[2].length+' 条不可选。不可选项排在最后，仍占一格。';
 };
 const clear=button('clearDraft','link','清空示例');
 clear.onclick=()=>{for(const t of fields)t.value='';count();fields[0].focus();};
 const sample=button('draftDemo','link','恢复示例');sample.onclick=()=>{
   fields[0].value='A 号\nB 号\nC 号\nD 号\nE 号';fields[1].value='F 号';fields[2].value='G 号';num.value=2;previous.value=s.k==='export'?2:1;toPage.value='1';count();
 };
 const input=h('input');input.type='file';input.accept='.txt,.csv';input.hidden=true;input.id='namesFile';
 const choose=button('attach','link',icon('folder'),'读入单列文件');choose.onclick=()=>input.click();
 const token=dialogToken;
 input.onchange=async()=>{
   const f=input.files[0];if(!f)return;
   try{
    if(f.size>64000||!/\.(csv|txt)$/i.test(f.name))throw Error('请选 64 KB 以下的单列 UTF-8 纯文本或 CSV。');
    const raw=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
    if(token!==dialogToken)return;
    if(/[,;\t"]/.test(raw))throw Error('只读单列、无表头的文本。多列文件请把名称列复制过来。');
    const vals=splitNames(raw);E.rows([vals]);fields[0].value=vals.join('\n');fields[1].value='';fields[2].value='';feedback('已载入 '+vals.length+' 条，应用前可以再改。');count();
   }catch(e){if(token===dialogToken)feedback(e instanceof TypeError?'读不到 UTF-8 文本。':e.message);}
   input.value='';
 };
 for(const f of [...fields,num])f.addEventListener('input',count);
 count();body.append(desc,h('div','tools',choose,clear,sample,input),cols,row,note);
 finish('应用到当前动作',()=>{
  try{
   const data=E.rows(fields.map(x=>splitNames(x.value))),size=Number(num.value),page=s.k==='scope'?Number(toPage.value):1;
   const old=+previous.value;
   if(withOld&&(!Number.isInteger(old)||old<1||old>(s.k==='export'?60:size)))throw Error('请填一个实际可以勾选的正整数，翻页前的勾选不能超过一页。');
   E.model(s.k,data,size,page,{previousCount:old});
   close();cancelJob();resetDecision();s.custom=true;s.caseNote=null;s.previous=withOld?old:undefined;s.data=data;s.size=size;s.page=page;
   if(s.ctx.source==='loading')s.ctx={source:'example'};
   paint(true);notify('已应用 '+data.length+' 条记录。');
  }catch(e){feedback(e.message);}
 });
}
function showList(k){
 const m=s.m,spec=E.specs[s.k],ids=k==='map'?null:s.before?m.initial.checked:m[k];
 open(k==='map'?'编号与当前名单':(s.before?'操作前':spec[k])+' · '+ids.length+' 条');
 const list=h('div','whole-list');
 for(const [i,t] of s.data.entries()){
  const included=ids?ids.includes(t.id):null;
  const status=k==='map'?(s.decision.expected.rules[0].must.includes(t.id)?'必须有':s.decision.expected.rules[0].never.includes(t.id)?'不能有':'待决定'):(included?'在名单里':'不在名单里');
  const loc=t.locked?'不可选':t.match?'筛选后第 '+(Math.floor(m.data.filter(r=>r.match).indexOf(t)/s.size)+1)+' 页':'筛选外';
  list.append(h('div','line-item',portrait(i),h('span','',fullName(m,t.id)),h('code','',t.id),h('small','',loc),h('strong',included?'blue':'',status)));
 }
 body.append(list);foot.append(button('close','solid','关闭'));
}
function partial(){
 const m=s.m;open('暂时不定这一点');
 body.append(h('p','explain',E.specs[s.k].fixed),h('p','sub','两种做法都要满足的部分先写成测试。下面的待定项无论出现与否都能通过。'),
  h('div','preview-partial',...[[m.common,'必须有'],[m.forbidden,'不能有'],[m.diff,'待决定']].map(([ids,text])=>h('p','',h('strong','',text),h('span','',UI.names(m,ids,8))))));
 finish('只验共同要求',()=>{close();pick('open');});
}
function pick(side){
 if(s.formEdited){snack('原句改过了。先点“找出分歧”更新这次比较。');$('sentence').focus();return;}
 if(!s.m?.valid)return;
 cancelJob();
 s.decision=E.contract(s.m,side);s.which=side;s.before=false;
 s.checkName=s.caseNote?'reported':s.k==='export'?'restored':side==='open'?'missing':Pack.demo(s.decision,'swap')?'swap':'missing';
 paint(true);notify('已生成 '+s.decision.req.cases.length+' 个验收用例。下面是故意给错的模拟结果。');
}
function trace(){
 const r=s.ctx,title=k=>E.specs[k]?.short||'范围外';
 if(s.formEdited){info('当前比较还没更新',['原句有改动。点“找出分歧”或按回车，再看新句子的匹配依据。']);return;}
 if(s.pending){info('正在本机读取中文模型',['首次使用会载入本机模型，并用自编例句训练动作分类器。你可以直接看示例，或自己选动作。']);return;}
 const manual=r.source==='manual'||r.source==='example';
 const result=s.k==='out'?'这次请手动选一个动作。':(manual?'本次演示用的是':'本次匹配到')+'“'+title(s.k)+'”。'+(r.choice?'原话里找到了范围，先复述给你确认。':'你可以比较两种做法。');
 const lines=[result];
 if(r.reason)lines.push(r.reason);
 if(r.neural){
   const suggest=k=>k==='out'?'暂时不提问':'建议比较“'+title(k)+'”';
   lines.push('只用动作规则，'+suggest(I.run(s.prompt,null,'guard-rule').k)+'。只按例句用词匹配，'+suggest(I.run(s.prompt,null,'guard-lex').k)+'。语义模型的第一候选是“'+title(r.neural)+'”。');
 }
 if(!manual){
   lines.push(r.source==='action'?'原句里有明确的操作，优先采用这个动作。':r.source==='hybrid'?'本机用 BGE 读中文，再结合例句用词和动作规则选题。模型只负责找问题。':r.fallback?'这次没有载入模型，沿用动作规则。':'本次使用字面规则或例句相似度，英文不调用中文模型。');
 }
 lines.push('只有你确认的范围才会写进验收包。'+(globalThis.WITH_BGE?'模型读自编例句和这句需求，名单留在表格里。':'当前版本按文字和动作规则匹配，可手动换动作。'));
 info('为什么比较这个动作？',lines);
}
function paste(){
 open('核对你的结果');
 const field=h('textarea','json-area');field.id='actual';field.spellcheck=false;field.setAttribute('aria-label','粘贴实际结果 JSON');
 field.placeholder=JSON.stringify({cases:s.decision.req.cases.map(q=>({id:q.id,ids:[],submitted:[]}))},null,2);
 if(s.actual)field.value=JSON.stringify(s.actual,null,2);
 const file=h('input');file.type='file';file.hidden=true;file.accept='.json,application/json';file.id='resultFile';
 const select=button('chooseResult','link',icon('folder'),'读入 JSON 文件');
 select.onclick=()=>file.click();
 const example=button('exampleResult','link','填入示例格式');
 example.onclick=()=>{field.value=field.placeholder;field.focus();feedback('这是空名单，换成你实际收到的编号再核对。');};
 const token=dialogToken;let edits=0;field.oninput=()=>{edits++;feedback('');};
 file.onchange=async()=>{
   const f=file.files[0],rev=++edits;if(!f)return;
   try{
    if(f.size>512*1024)throw Error('too big');
    const raw=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
    if(token!==dialogToken||rev!==edits)return;
    field.value=raw;feedback('已读取文件，点下方按钮开始核对。');
   }catch(e){if(token===dialogToken)feedback('请使用 512 KB 以内的 UTF-8 JSON。');}
   file.value='';
 };
 const viewOnly=h('input');viewOnly.type='checkbox';viewOnly.id='viewOnly';viewOnly.checked=!!s.viewOnly;
 body.append(h('p','sub','ids 是勾选或导出的编号。submitted 是实际提交函数产生的名单。请在测试环境拦截，勿真实发送。'),
  h('label','viewOnly',viewOnly,' 这次只验界面，允许缺少提交名单'),
  h('div','tools',select,example,file),field);
 finish('核对结果',()=>{
   const raw=field.value.trim();let data;
   if(new TextEncoder().encode(raw).length>512*1024){feedback('请缩小到 512 KB 以内。');return;}
   try{data=JSON.parse(raw);}catch(e){feedback('无法读取 JSON。可以先看示例格式，检查双引号和逗号。');return;}
   if(!data||!Array.isArray(data.cases)||data.cases.length>24){feedback('需要包含 cases 的 JSON 对象。请查看示例格式。');return;}
   s.actual=data;s.viewOnly=viewOnly.checked;s.checkName='mine';close();checkAgain();
 });
 field.focus();
}
function checkAgain(){
 paint();
 const v=document.querySelector('.verdict');if(!v)return;
 v.tabIndex=-1;v.focus({preventScroll:true});notify(v.textContent);
 v.scrollIntoView({block:'nearest',behavior:'instant'});
}
async function copy(){
 const text=Pack.handoff(s.decision);
 try{await navigator.clipboard.writeText(text);snack('已复制第一条例子和接入说明。完整用例可随验收包交给 Agent。');}
 catch(e){
  open('复制给开发 Agent');
  const field=h('textarea','json-area');field.readOnly=true;field.value=text;field.setAttribute('aria-label','待复制内容');
  body.append(h('p','sub','浏览器未允许直接复制。下面的内容已选中，可用 Ctrl+C 或长按复制。'),field);
  foot.append(button('close','solid','完成'));field.focus();field.select();
 }
}
function usage(){
 open('下载后怎么跑？');
 body.append(h('p','explain','解压后在该文件夹打开终端。装有 Node.js 18.18 或更高版本即可运行。'),
 h('pre','','node check.cjs demo/pass.json\nnode check.cjs demo/fail.json'),
 h('p','sub','第一条应该通过。第二条故意给出错误名单，看检查器能否发现。'),
 h('p','explain','把 request.json 交给开发 Agent。每一例都用实际组件或业务函数重做一次，再照 actual.template.json 的格式返回编号。'),
 h('pre','','node check.cjs actual.json'),
 h('p','sub','也能在这个页面点“用自己的结果”。默认还核对提交名单。若只验界面，可用 node check.cjs actual.json --view-only。请勿真的发消息。'));
 if(s.k==='scope')body.append(h('p','explain','试跑附带的报名表。第一条用旧位置找人，第二条按固定编号。选了“只勾本页”时先失败再通过。'),h('pre','','node demo/signup.cjs page position | node check.cjs -\nnode demo/signup.cjs page id | node check.cjs -'));
 foot.append(button('close','solid','知道了'));
}
function resetList(){s.data=E.example();s.size=2;s.page=1;s.custom=false;s.previous=undefined;s.caseNote=null;}
function flip(before){
 s.before=before;paint();
 const el=document.querySelector('.seg[aria-pressed="true"]');el?.focus({preventScroll:true});notify(document.querySelector('.difference')?.textContent||'');
}
function handpick(k){
 if(!E.cases.includes(k))return;
 const t=$('sentence').value.trim();
 close();cancelJob();apply({source:'manual',k,choice:null},t||E.specs[k].example);
}
document.addEventListener('click',e=>{
 const node=e.target.closest('button[data-act]');if(!node||node.disabled)return;
 const a=node.dataset.act;
 if(a==='close'){close();return;}
 if(a==='help'){info('先看两份名单，再决定一件事',[
  '把第一行改成你的需求，按回车。比如“给报名表加个全选”。也可以从“换个例子”开始。',
  '点“操作前”看看原来勾了谁，再试一次动作。点人数能看完整名单。识别错了可换动作，也能用自己的名单。',
  '选定后，用模拟回传找出多选或漏选的人。还没想清楚时，先验共同要求。验收包可以拿去测自己的代码。',
  '这页只在本机运行，刷新后清空。需要留存决定时请先下载验收包。']);return;}
 if(a==='policy'){info('这里只比较名单范围',[
  '适合带筛选和分页的平面列表。可以比较全选、翻页、追加选择、收窄筛选、取消全选、导出的成员变化。',
  '例如“全选只勾本页”，会先复述范围让你确认。“表头应该显示半选吗”涉及样式，当前用例无法验证。',
  '演示最多 60 条，按顺序先筛选再分页，不可选的行占一格。默认按文字匹配，安装本地模型后可按中文语义匹配。每句只比较一个动作。',
  '页面不连接应用或调用外部服务。验收包保存编号和列表结构，不带姓名与原句。']);return;}
 if(a==='origin'){trace();return;}
 if(a==='examples'){samples();return;}
 if(a.startsWith('example-')){
  const k=a.slice(8);if(!E.cases.includes(k))return;
  close();resetList();
  if(k==='turn'){s.size=3;s.previous=3;}
  if(k==='stack'){s.previous=2;}
  editText(E.specs[k].example);analyze($('sentence').value);return;
 }
 if(a==='publicCase'){
  close();cancelJob();resetList();resetDecision();
  s.k='stack';s.custom=true;s.ctx={source:'example'};s.formEdited=false;s.size=10;s.previous=10;
  s.prompt='先在第一页全选，翻到第二页再次全选。第二页必须勾满。';
  s.data=E.rows([Array.from({length:20},(_,i)=>'第'+(i+1)+'项')]);
  s.caseNote='示例每页 10 条。第二页必须全勾上，第一页是否保留尚未说明。';
  editText(s.prompt);paint(true);return;
 }
 if(a==='topics'||a==='manualWait'){topics();return;}
 if(a.startsWith('topic-')){handpick(a.slice(6));return;}
 if(a==='roster'){roster();return;}
 if(a==='sampleData'){resetList();paint(true);return;}
 if(a==='before'||a==='after'){flip(a==='before');return;}
 if(a==='reopen'){s.ctx={...s.ctx,choice:null};paint(true);notify('两种做法都已展开。');return;}
 if(a==='partial'){partial();return;}
 if(a==='map'||a==='list-A'||a==='list-B'){showList(a==='map'?'map':a.slice(-1));return;}
 if(a==='pick-A'||a==='pick-B'){pick(a.slice(-1));return;}
 if(a==='back'){resetDecision();paint(true);resize();return;}
 if(!s.decision)return;
 if(a.startsWith('test-')){s.checkName=a.slice(5);checkAgain();return;}
 if(a==='paste'){paste();return;}
 if(a==='zip'){
  try{Pack.download(s.decision);snack('已请求下载。解压后从 README.md 开始。');}
  catch(e){snack('浏览器未能生成文件。可以先复制给 Agent。');}return;
 }
 if(a==='copy'){copy();return;}
 if(a==='instructions'){usage();return;}
});
dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close();});
$('edit').onsubmit=e=>{e.preventDefault();analyze($('sentence').value);};
$('sentence').addEventListener('keydown',e=>{
 if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();$('edit').requestSubmit();}
});
$('sentence').addEventListener('input',()=>{
 const restore=waiting;cancelJob();s.formEdited=$('sentence').value.trim()!==s.prompt;
 if(s.ctx.source==='loading')s.ctx={source:'example'};
 if(restore)paint();else origin(s);
 resize();
});
for(const event of ['dragover','drop'])window.addEventListener(event,e=>{if(e.dataTransfer?.files.length||e.dataTransfer?.types.includes('Files'))e.preventDefault();});
window.addEventListener('resize',resize);
editText(s.prompt);paint();analyze(s.prompt,true);
})();
