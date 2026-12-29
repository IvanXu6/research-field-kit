/* Exported instructions consist of static language and generated anonymous IDs only. */
(function(g,Scene,Check,Booking){
'use strict';
const json=x=>JSON.stringify(x,null,2)+'\n';
const ids=a=>a.length?a.join('、'):'无';
function explain(result){
 const r=result.req,s=Scene.specs[r.topic];
 return r.decision==='open'?'只验共同要求。暂不决定'+s.other+'。':s[r.decision]+'。';
}
function handoff(result){
 const {req:r,expected}=result,s=Scene.specs[r.topic],first=r.cases[0],q=expected.rules[0];
 return [
 '请为“'+s.short+'”实现并验证以下行为。',
 '触发动作是'+s.trigger+'。'+explain(result)+s.fixed,
 '只处理这里约定的动作。不要做实际群发、修改生产数据或替我决定未定项。',
 '首例必须包含 '+ids(q.must)+'。必须排除 '+ids(q.never)+'。暂不限制 '+ids(q.undecided)+'。',
 '把下面的输入交给真实组件或业务函数。编号是稳定的行 ID，列表先筛选，再分页，不可选项仍占位。initial.checked 是动作前完整勾选。用 source 区分手动勾选与程序恢复。',
 JSON.stringify(first),
 '返回该次操作后的'+(r.topic==='export'?'导出行':'全部已选行')+' ID，保留真实结果里的重复值。若附了验收包，按 request.json 跑完每例，生成 actual.json。submitted 是从实际提交处理函数截获的成员编号，请用测试环境替换发送接口。只有先声明仅验界面时才可省略。切勿真实发送。用 node check.cjs actual.json 核对。'
 ].join('\n');
}
function demo(result,which){
 const side=result.req.decision==='B'?'right':'left';
 if(result.req.topic==='scope'&&['pass','other','swap'].includes(which)){
  const mode=(side==='left')!==(which==='other')?'page':'matches';
  if(which!=='swap'||mode==='page'){
   const trial=Booking.run(result.req.cases,mode,which==='swap'?'position':'id');
   if(which!=='swap'||!Check.check(result.expected,trial).passed)return trial;
  }
 }
 const data=structuredClone(result[which==='other'?(side==='left'?'right':'left'):side]);
 if(which==='restored'){
   if(result.req.topic!=='export')return null;
   data.cases.find(c=>c.id==='restored').ids=[];
   return data;
 }
 for(const c of data.cases)c.submitted=c.ids.slice();
 if(which==='swap'){
  // Keep the UI selection correct, corrupt only the simulated receiver list.
  let done=false;
  for(const [i,c] of data.cases.entries()){
   const key=result.expected.rules[i];
   if(c.ids.length&&key.never.length){
    c.submitted=[key.never[0],...c.ids.slice(1)];done=true;break;
   }
  }
  if(!done)return null;
 }
 if(which==='missing'){
  let done=false;
  for(const [i,c] of data.cases.entries()){
   const rule=result.expected.rules[i];
   if(rule.must.length){c.ids=c.ids.filter(z=>z!==rule.must[0]);done=true;break;}
   if(rule.never.length){c.ids.push(rule.never[0]);done=true;break;}
  }
  if(!done)throw Error('没有可演示的反例。');
 }
 return data;
}
function files(result){
 const s=Scene.specs[result.req.topic];
 const text=[
 '# 这一勾  ·  '+s.short,'',
 result.req.description,'',
 '## 先跑一个正例和一个反例','',
 '用 Node.js 18.18 或更高版本打开此目录。无需联网或安装依赖。','',
 '    node check.cjs demo/pass.json',
 '    node check.cjs demo/fail.json','',
 '第一条应通过。第二条故意给错记录，应失败。两条只用于验证检查器。','',
 '## 接自己的实现','',
 '1. 将 request.json 交给开发 Agent。每个用例独立重置列表，保留输入顺序。id 对应稳定记录，match 表示符合指定筛选，locked 表示不可勾选。filter 为 all 时显示所有记录，为 match 时先过滤再分页。locked 行在所属页仍占一格。page 和页码从 1 开始。checked 为动作前的已选 ID。source 为 manual 时逐项选择，restored 时由程序恢复同一勾选集合。','',
 '2. 重现 '+s.trigger+'。'+(result.req.topic==='export'?'收集实际导出行的 ID。':'收集操作后的全部已选 ID，含不在当前页的勾选。')+'nextPage 翻到下一页。applyFilter 将 all 改为 match。selectHeader 点击总表头。selectPage 选中当前页。uncheckHeader 取消当前页表头。export 取导出结果。','',
 '3. 按 actual.template.json 的结构，将每条实际结果写入 actual.json，保留重复 ID。ids 必填。submitted 为提交处理函数构造的 ID 数组，与 ids 按集合逐项核对，即使范围未定也必须一致。缺少该数组时，默认返回 INCOMPLETE。仅验界面请显式加 --view-only。不要实际群发或改动线上记录。','',
 '4. 执行 node check.cjs actual.json。退出码 0 表示满足已写出的约束，1 表示结果不符，2 表示读取错误，3 表示缺少提交证据。PARTIAL 表示仅检验共同要求，退出码为 0。也能在原网页保留同一决定时贴入 JSON。','',
 'expected.json 列出必须包含的 must、禁止的 never、未决定的 undecided。未决定的项目可出现也可不出现。结果无须排序，重复、缺题或多出编号均不会通过。校验的是快照中的 ID 集合，不覆盖排序、样式、权限、实际发送和其他操作。','',
 '结果示例只演示结构。用实际功能采集结果，勿将参考数据复制成实现。',''
 ].join('\n');
 const f={'README.md':text,'request.json':json(result.req),'expected.json':json(result.expected),'check.cjs':Check.script(),
   'actual.template.json':json({cases:result.req.cases.map(q=>({id:q.id,ids:null,submitted:null}))}),
   'demo/pass.json':json(demo(result,'pass')),'demo/fail.json':json(demo(result,'missing'))};
 if(result.req.topic==='scope'){
   f['demo/signup.cjs']=Booking.script();
   f['README.md']+=[
   '', '## 试跑独立的报名表函数','',
   '在刚才的终端运行。这个例子只取 request.json 中的用例，未读取 expected.json。没有网络或真实群发。','',
   '    node demo/signup.cjs page position | node check.cjs -',
   '    node demo/signup.cjs page id | node check.cjs -',
   '    node demo/signup.cjs matches id | node check.cjs -','',
   'page 勾选当前页，matches 跨页选择所有匹配项。第一次提交前，原本排首位的人移到了队尾。按旧位置 position 查人会把同样的条数发给不同的人，id 按稳定编号查询。只勾本页时，以上三条依次失败、通过、失败。如果选择跨页，只有第三条通过。只验共同要求时，两种按编号的做法都可通过。','',
   '运行 node demo/signup.cjs page id 可直接查看这次结果。把输出贴回网页也能复核。',''
   ].join('\n');
 }
 if(result.req.topic==='export'){
   f['demo/restored-empty.json']=json(demo(result,'restored'));
   f['README.md']+=[
    '', '## 再检查一次程序恢复的勾选','',
    '    node check.cjs demo/restored-empty.json','',
    '这是恢复勾选后导出空表的模拟。手动选择能导出相应记录，程序恢复同一份选择后却导出空表。应当只有 restored 失败。要测试自己的应用，请分别用界面和程序构造选择，核对真实导出的行 ID。','',
    ''
   ].join('\n');
 }
 const swapped=demo(result,'swap');if(swapped)f['demo/same-count.json']=json(swapped);
 return f;
}
function download(result){
 const f=files(result),data={};
 for(const [path,body] of Object.entries(f))data[path]=new TextEncoder().encode(body);
 const raw=g.LocalZip.store(data);
 const blob=new Blob([raw],{type:'application/zip'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='这一勾-'+Scene.specs[result.req.topic].short+'-'+(result.req.decision==='open'?'共同要求':result.req.decision)+'.zip';
 a.hidden=true;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),45000);
 return a.download;
}
const api={files,demo,handoff,download,explain};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.Pack=api;
})(globalThis,typeof module!=='undefined'&&module.exports?require('./engine.js'):globalThis.Scene,typeof module!=='undefined'&&module.exports?require('./verify.js'):globalThis.Check,typeof module!=='undefined'&&module.exports?require('./signup.js'):globalThis.Booking);
