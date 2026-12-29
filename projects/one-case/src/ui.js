'use strict';
const $=id=>document.getElementById(id);
const glyphs={
  right:'M4 12h16m-6-6 6 6-6 6',left:'M20 12H4m6 6-6-6 6-6',down:'M12 4v16m-6-6 6 6 6-6',
  plus:'M12 5v14M5 12h14',x:'M6 6l12 12M6 18 18 6',check:'m5 12 5 5 9-10',
  file:'M5 3h10l4 4v14H5zM9 17v-3m3 3V9m3 8v-5',
  lock:'M6 10h12v10H6zM8 10V7a4 4 0 1 1 8 0v3m-4 4v2',
  again:'M3 10a9 9 0 1 1 2 8M3 4v6h6',
  copy:'M9 8h11v13H9zM5 16H3V3h12v2',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0zM12 11v5m0-9v.5',
  tag:'M3 3h9l9 9-9 9-9-9zM9 7.5A1.5 1.5 0 1 1 6 7.5a1.5 1.5 0 0 1 3 0z',
  edit:'m4 16 12-12 4 4L8 20H4zM14 6l4 4',
  branch:'M5 6h4c5 0 2 12 7 12h4m0-12h-4c-5 0-2 12-7 12H5m12-15 3 3-3 3m0 6 3 3-3 3',
  sheet:'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18',
  arrow:'M8 6h10v10M6 18 18 6',code:'m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16'
};
const icon=name=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyphs[name]+'"/></svg>';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const show=v=>v===null?'无法计算':v===''?'空字符串':/^\s|\s$/u.test(v)?JSON.stringify(v):String(v);
const ruleName=r=>r.name.replace(/^第 1 词/,'取第一个词').replace(/^最后一词/,'取最后一个词')
  .replace(/^第 (\d+) 数字段/,'取第$1段数字').replace(/^最后一数字段/,'取最后一段数字')
  .replace(/^第 (\d+) 字母段/,'取第$1段字母').replace(/^最后一字母段/,'取最后一段字母')
  .replace(/^第 (\d+) (.+)分段/,'按$2拆开取第$1段').replace(/^最后一(.+)分段/,'按$1拆开取末段')
  .replace(/^去头 (\d+) 去尾 (\d+)$/,'去掉前 $1 位和末 $2 位');
const code=v=>'<code>'+esc(show(v))+'</code>';
const btn=(id,label,kind='text')=>'<button type="button" class="'+kind+'" data-act="'+id+'">'+label+'</button>';
const row=(x,y,text,cls='')=>'<div class="line '+cls+'">'+code(x)+icon('right')+code(y)+'<span class="badge">'+text+'</span></div>';
const initial=key=>({key,stage:0,choice:-1,variant:0,extra:false,manual:null});
let state=initial('order'),custom=null;
let d,q,returnFocus;
const pages=[],customs=[];
const steps=['选一个结果','确认规则','试一次改动'];
function record(){
  pages.push({...state});
  try{history.pushState({case:pages.length-1},'');}catch{}
}
try{history.replaceState({case:0},'');}catch{}
pages.push({...state});
window.addEventListener('popstate',ev=>{
  if($('modal').open)$('modal').close();
  state={...(pages[ev.state?.case]||pages[0])};
  if(state.key==='custom')custom=customs[state.customId];
  render(true);
});
function move(fields,push=true){
  if($('modal').open)$('modal').close();
  state={...state,...fields};
  if(push)record();
  render(true);
}
function barcode(text){
  let bits='10110100';
  for(const ch of text.slice(0,18)){
    const value=ch.charCodeAt(0);
    bits+='10'+value.toString(2).padStart(7,'0').replaceAll('000','010')+'0';
  }
  bits+='1101011';
  return '<svg class="barcode" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 '+bits.length+' 30">'+[...bits].map((v,i)=>v==='1'?'<rect x="'+i+'" width=".94" height="30" fill="currentColor"/>':'').join('')+'</svg>';
}
function art(input,value,failed){
  const [x,y]=d.seed;
  const text=show(input);
  const mark=state.stage===0?'待确认':state.stage===1?'已确认':failed?'已拦下':'已通过';
  const seq=String(Math.max(0,q.position+2)).padStart(2,'0');
  const pair=state.stage===0||q.position<0?[x,y]:[input,value];
  return '<section class="art" aria-label="当前样例">'+
    '<svg class="route" aria-hidden="true" viewBox="0 0 480 540" preserveAspectRatio="xMidYMid slice">'+
    '<g fill="none" stroke="#84b1a2" stroke-width="1.4" opacity=".45">'+
    '<path d="M-10 135H83c68 0 72-61 141-61H550M-8 146H86c68 0 72-61 141-61H530M-5 157H89c68 0 72-61 141-61H540"/>'+
    '<path stroke-dasharray="6 6" d="M-10 411H140c75 0 100-242 174-242H500"/>'+
    '<path d="M-17 369h146c100 0 56 72 188 72h177M-20 380h143c100 0 56 72 188 72h183"/>'+
    '<path d="M380-12v78c0 64-91 54-91 109v195c0 53-83 38-83 106v110" stroke-dasharray="3 6"/>'+
    '</g><g stroke="#dfeddf" stroke-width="2" fill="#143d38"><circle cx="338" cy="85" r="5"/><circle cx="87" cy="380" r="5"/></g>'+
    '<g stroke="#ff8356" fill="#ff8356"><circle cx="380" cy="441" r="4"/><circle cx="111" cy="130" r="4"/></g></svg>'+
    '<div class="art-header"><span><i class="spark"></i>'+esc(q.position<0?'示例输入':state.stage?'你选的例子':'需要你决定')+'</span><span class="mono">CASE / '+(state.key==='order'?'01':state.key==='number'?'02':'03')+'</span></div>'+
    '<div class="ticket"><div class="body"><div class="caption"><span>'+icon(state.key==='order'?'tag':'sheet')+d.kicker+'</span><span>ROW &nbsp; '+seq+'</span></div>'+
    '<div class="serial '+(text.length>15?'long':text.length>9?'medium':'')+'"><mark>'+esc(text)+'</mark></div></div>'+
    '<div class="stub">'+barcode(text)+'<span class="stamp '+(mark==='已确认'||mark==='已通过'?'good':'')+'">'+mark+'</span></div></div>'+
    '<div class="seed"><span>'+(state.stage?'你的选择':'已知首例')+'</span><div>'+code(pair[0])+icon('right')+code(pair[1])+'</div></div></section>';
}
function heading(title,sub){
  return '<div class="stage"><span class="progress" aria-hidden="true">'+steps.map((_,i)=>'<i class="'+(i<=state.stage?'on':'')+'"></i>').join('')+'</span><span>'+steps[state.stage]+'</span><span class="mono">0'+(state.stage+1)+' / 03</span></div><h1 tabindex="-1">'+title+'</h1><p class="sub">'+sub+'</p>';
}
function choicePanel(){
  if(q.position<0){
    const any=d.rules.length>0;
    return heading(any?'这一批没有分歧':'还没找到合适的规则',any?'当前规则对这些输入给出了相同结果。可以再加一条格式不同的输入。':'本地工具支持截取、分段、大小写和部分数字格式。可以换个例子，或直接写下预期结果。')+
      (any?'<div class="compare">'+d.pool.slice(0,3).map(s=>row(s,Probe.run(d.rules[0],s),'预览')).join('')+'</div>':'')+
      btn('custom','编辑输入'+icon('edit'),'primary wide')+
      '<div class="bottom">'+btn('order',icon('left')+'回到订单示例')+btn('test',icon('code')+'查看首例测试')+'</div>';
  }
  return heading(state.key==='number'?'入库 4821 件，怎么显示？':d.title,
    state.key==='number'?'你在改仓库看板。四种写法，前三行结果一样，到这行才有分歧。':d.intro)+
    '<div class="choices">'+q.options.map((o,i)=>{
      const large=show(o.value).length>7;
      return btn('pick'+i,'<kbd>'+String.fromCharCode(65+i)+'</kbd><code class="'+(large?'long':'')+'">'+esc(show(o.value))+'</code><span class="name">'+esc(ruleName(o.rules[0]))+'</span>'+icon('right'),'option');
    }).join('')+'</div><div class="bottom">'+btn('manual',icon('edit')+'都不对，自己填')+
    btn('why',icon('info')+'为什么问这行？')+'</div>';
}
function confirmPanel(option,value) {
  if(!option){
    return heading('已留下你的答案','现有规则都算不出这个结果。先把它写成测试，等有新实现时再核对。')+
    '<div class="compare">'+row(...d.seed,'首例')+row(q.input,value,'新测试','active')+'</div>'+
    btn('test','查看两条测试'+icon('code'),'primary wide')+
    '<div class="bottom">'+btn('back',icon('left')+'重新选择')+btn('custom','试我的数据'+icon('edit'))+'</div>';
  }
  const rule=option.rules[0];
  const val=x=>Probe.run(rule,x);
  let intro,more='';
  let preview=d.pool.filter(t=>t!==q.input).slice(0,2);
  let title=esc(ruleName(rule));
  {
    intro='你确认的一行已加入测试。其他行只是预览，不会自动保存。';
    if(option.rules.length>1)more='<p class="note">还有 '+(option.rules.length-1)+' 种写法也符合这行。这里先用第一种。</p>';
  }
  return heading(title,intro)+'<div class="compare">'+row(q.input,value,'新测试','active')+
    preview.map(x=>row(x,val(x),'预览')).join('')+'</div>'+more+
    btn('run','试一次代码改动'+icon('right'),'primary wide')+
    '<div class="bottom">'+btn('back',icon('left')+'重新选择')+btn('test',icon('code')+'查看测试')+'</div>';
}
function resultPanel(t){
  const extra=state.extra,miss=t.later&&t.later.expected!==t.later.actual&&!t.blocked;
  const title=extra?'补上一行，拦住了改动':t.blocked?'新测试拦住了改动':miss?'测试通过了，长数字却变了':'测试全部通过';
  const intro=(state.key==='number'?'试着缩窄手机端列宽，却把代码改成了「'+esc(t.change)+'」。':'模拟改动「'+esc(t.change)+'」。')+(t.blocked?'首例仍然通过，下面这行却变了。':miss?'已确认的两行都没变，试试更长的输入。':'这两行的结果都没变。');
  const feedback=miss?'<p class="note">输入 '+code(t.later.x)+'，旧规则给出 <strong>'+code(t.later.expected)+'</strong>，改动后却是 <strong>'+code(t.later.actual)+'</strong>。要保留旧结果吗？</p>':'';
  return heading(title,intro)+'<div class="compare" role="table" aria-label="改动后的回归结果"><div class="verdict" role="row"><span>输入</span><span>期望</span><span>改动后</span><span></span></div>'+
    t.rows.map(r=>'<div role="row" aria-label="'+(r.actual===r.expected?'通过':'未通过')+'" class="verdict '+(r.actual===r.expected?'':'fail')+'">'+code(r.x)+code(r.expected)+code(r.actual)+icon(r.actual===r.expected?'check':'x')+'</div>').join('')+'</div>'+feedback+
    (miss?btn('add','保留 '+esc(t.later.expected)+'，再测一次'+icon('plus'),'primary wide'):
      d.changes&&!extra?btn('switch','换个改法，试试漏检'+icon('branch'),'primary wide'):
      btn('test','查看测试代码'+icon('code'),'primary wide'))+
    '<div class="bottom">'+btn('previous',icon('left')+(extra?'撤销补例':state.variant?'上一次改动':'返回规则'))+
    (extra||!d.changes?btn('back',icon('again')+'重新选择'):btn('test',icon('code')+'查看测试'))+'</div>';
}
function render(focus=false){
  d=state.key==='custom'?custom:Lab.demos[state.key];
  q=Lab.query(d);
  const o=q.options[state.choice],v=o?o.value:state.manual;
  const t=state.stage===2?Lab.trial(d,q,v,state.variant,state.extra):null;
  $('nav').innerHTML=['order','number','custom'].map((key,i)=>
    '<button type="button" data-act="'+key+'" aria-current="'+(key===state.key)+'">'+(i===2?icon('plus')+'我的数据':Lab.demos[key].label)+'</button>').join('');
  $('main').innerHTML=art(q.input??d.seed[0],v,t?.blocked)+'<section class="sheet">'+
    (state.stage===0?choicePanel():state.stage===1?confirmPanel(o,v):resultPanel(t))+'</section>';
  $('source').innerHTML=icon('lock')+'仅在本机运行　·　'+esc(d.source);
  $('hint').textContent=state.stage?'切换场景可重新开始':q.options.length?'按 A – '+String.fromCharCode(64+q.options.length)+' 选择，或直接点击':'在「我的数据」里修改';
  if(focus){
    document.querySelector('h1').focus({preventScroll:true});
    if(window.scrollY>0)window.scrollTo({top:0,behavior:'instant'});
  }
}
function modal(title,body){
  returnFocus=document.activeElement;
  $('inside').innerHTML='<div class="dialog-title"><h2 id="modalTitle">'+title+'</h2><button type="button" data-act="close" aria-label="关闭">'+icon('x')+'</button></div>'+body;
  $('modal').showModal();
  $('modal').scrollTop=0;
}
$('modal').addEventListener('close',()=>{if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});});
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))$('modal').close();});
function explain(){
  const first=q.position?d.pool[0]:null;
  const message=first?'比如 '+code(first)+'，所有候选都给出 '+code(Probe.run(d.rules[0],first))+'。':'';
  modal('为什么问这行？','<p>'+code(d.seed[0])+' 得到 '+code(d.seed[1])+'，有 '+d.rules.length+' 种写法能做到。'+message+'</p><p>程序依次试算，遇到第一处答案不同的输入 '+code(q.input)+' 就停下。你只需决定这一行。</p>'+
    '<div class="compare" style="margin-top:18px">'+q.options.map(o=>row(q.input,o.value,esc(ruleName(o.rules[0])))).join('')+'</div>'+
    '<p class="note">'+(state.key==='number'?'仓储数字是虚构的。原样保留和取整在这里都给出 4821。':state.key==='order'?'订单是自拟场景，三个程序事先写好。':'规则由本机根据首例枚举，至多保留四种不同的处理方式。')+' 页面现场运行代码，不调用在线模型。</p>');
}
function manual(){
  modal('你希望它输出什么？','<form id="manualForm"><p>输入为 '+code(q.input)+'。没有合适规则时，会只留下测试。</p>'+
    '<label class="field">预期结果<input id="answer" autocomplete="off" maxlength="120" placeholder="留空代表空字符串"></label>'+
    btn('saveManual','确认结果'+icon('check'),'primary wide')+'</form>');
  $('manualForm').onsubmit=e=>{e.preventDefault();act('saveManual');};
  $('answer').focus();
}
function edit(){
  const base=custom||{seed:['AA-108','108'],pool:['TT-2-007','W-019','QZ-09-18']};
  modal('试试自己的数据','<p>给一行示范，再贴几行同类文本。内容只保留在当前页面。</p><form id="inputForm">'+
    '<div class="fields"><label class="field">示范输入<input id="seedX" autocomplete="off" maxlength="120"></label>'+
    '<label class="field">期望输出<input id="seedY" autocomplete="off" maxlength="120"></label></div>'+
    '<label class="field">其他输入，每行一条<textarea id="pool" rows="5" maxlength="6000" spellcheck="false"></textarea></label>'+
    '<p id="error" class="status" role="alert"></p><p class="note">适合拆分编号、提取姓名和调整数字格式。最多 50 行，每行 120 个字符。</p>'+
    btn('fit','找出第一处分歧'+icon('right'),'primary wide')+'</form>');
  $('seedX').value=base.seed[0];$('seedY').value=base.seed[1];$('pool').value=base.pool.join('\n');
  $('inputForm').onsubmit=e=>{e.preventDefault();act('fit');};
}
function displayTests(){
  const pairs=[d.seed];
  const o=q.options[state.choice];
  if(state.stage)pairs.push([q.input,o?o.value:state.manual]);
  if(state.extra)pairs.push([d.later,Probe.run(o.rules[0],d.later)]);
  const data={examples:pairs,pool:d.pool.filter(x=>!pairs.some(([known])=>x===known))};
  const source=CaseKit.testCode(pairs);
  modal('留下这 '+pairs.length+' 条测试','<p>下载测试，放到你信任的 <code>transform.cjs</code> 旁边。下次改动后运行 <code>node case.test.cjs</code>。也可只保存 JSON，供其他语言核对。</p>'+
    '<div class="downloads">'+btn('download','下载测试'+icon('down'))+btn('json','保存 JSON'+icon('down'))+btn('copy','复制代码'+icon('copy'))+'</div>'+
    '<p class="status" id="copyStatus" role="status"></p><pre id="snippet">'+esc(source)+'</pre><p class="note">刷新会清空选择。测试只含已确认的例子，JSON 还包含待核对的输入。请把文件保存在本地。</p>');
  const save=(name,value)=>{
    const url=URL.createObjectURL(new Blob([value],{type:'application/octet-stream'}));
    const a=document.createElement('a');a.href=url;a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
    $('copyStatus').textContent='已请求下载 '+name+'，请查看下载列表。';
  };
  document.querySelector('[data-act=download]').onclick=()=>save('case.test.cjs',source);
  document.querySelector('[data-act=json]').onclick=()=>save('confirmed.json',JSON.stringify(data,null,2)+'\n');
}
function results(){
  modal('把答案留到下次改代码','<p><strong>先试订单编号。</strong> CA-104 取 104 有三种写法。点选 032，再试着去掉开头的零。首例通过，新例会告诉你哪里变了。</p>'+
    '<p><strong>再换成你的输入。</strong> 点「我的数据」，示范一对输入和结果，再贴几条待处理的文本。程序按顺序找到首个分歧。都不对时可手填。</p>'+
    '<p><strong>保存测试。</strong> 选「查看测试」，下载独立的测试脚本或 JSON。脚本需要 Node.js 22 和你自己的同步函数，例如 </p>'+
    '<pre>module.exports = x =&gt; x.split("-").at(-1);</pre>'+
    '<p>想比对两个实现的实际输出？用包内 <code>samples/order.json</code> 的格式运行 <code>node bin/cases.cjs ask samples/order.json</code>。</p>'+
    '<p class="note">程序只能检查你确认过的输入。即使今天所有写法一致，也值得单独保留长编号或前导零的例子。</p>');
}
function act(key){
  if(!key)return;
  if(key.startsWith('pick')){
    const i=Number(key.slice(4));if(q.options[i])move({stage:1,choice:i,manual:null});return;
  }
  switch(key){
    case 'close':$('modal').close();break;
    case 'number':case 'order':move(initial(key));break;
    case 'custom':edit();break;
    case 'fit':{
      const x=$('seedX').value,y=$('seedY').value;
      const pool=[...new Set($('pool').value.split(/\r?\n/).filter(s=>s.trim().length && s!==x))];
      if(!x.trim().length||!pool.length||pool.length>50||pool.some(s=>s.length>120)){
        $('error').textContent='请填写示范输入，并给出 1 至 50 条不同于首例的输入。每条最多 120 个字符。';return;
      }
      custom=Lab.getCustom(x,y,pool);customs.push(custom);
      move({...initial('custom'),customId:customs.length-1});break;
    }
    case 'back':move({...initial(state.key),customId:state.customId});break;
    case 'manual':manual();break;
    case 'saveManual':{
      const a=$('answer').value;
      move({stage:1,choice:q.options.findIndex(o=>o.value===a),manual:a});break;
    }
    case 'why':explain();break;
    case 'run':move({stage:2,variant:0,extra:false});break;
    case 'switch':move({variant:1,extra:false});break;
    case 'add':move({extra:true});break;
    case 'previous':if(state.extra)move({extra:false});else if(state.variant)move({variant:0});else move({stage:1});break;
    case 'test':displayTests();break;
    case 'copy':{
      const done=$('copyStatus');
      const fail=()=>{
        const range=document.createRange();range.selectNodeContents($('snippet'));
        const sel=getSelection();sel.removeAllRanges();sel.addRange(range);done.textContent='代码已选中，请按 Ctrl+C 复制。';
      };
      if(navigator.clipboard)navigator.clipboard.writeText($('snippet').textContent).then(()=>{done.textContent='已复制，可以粘贴进项目。';},fail);
      else fail();
      break;
    }
    case 'results':results();break;
  }
}
$('results').innerHTML=icon('file')+'使用说明';
$('results').dataset.act='results';
document.addEventListener('click',e=>{const action=e.target.closest('button')?.dataset.act;if(action)act(action);});
document.addEventListener('keydown',e=>{
  if($('modal').open||e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
  if(e.key==='Escape'&&state.stage){act(state.stage===2?'previous':'back');return;}
  if(!state.stage && /^[a-d]$/i.test(e.key))act('pick'+(e.key.toLowerCase().charCodeAt(0)-97));
});
render();
