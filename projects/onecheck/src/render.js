(function(g){
'use strict';
const {icon,portrait}=Art,E=Scene,$=id=>document.getElementById(id);
function h(tag,css,...kids){
 const el=document.createElement(tag);if(css)el.className=css;
 for(const kid of kids.flat())if(kid!=null&&kid!==false)el.append(kid);
 return el;
}
const button=(act,css,...kids)=>{const el=h('button',css,...kids);el.type='button';el.dataset.act=act;return el;};
function notify(s){$('live').textContent=s;}
const state={k:'scope',data:E.example(),size:2,page:1,which:'',ctx:{source:'loading'},before:false,prompt:E.specs.scope.example,
 pending:true,custom:false,changed:false,checkName:'swap',actual:null,decision:null,formEdited:false};
const short=(s,n)=>Array.from(s).length<=n?s:Array.from(s).slice(0,n).join('')+'…';
const fullName=(s,id)=>{
 const p=s.data.find(t=>t.id===id);
 return !p?id:p.name+(s.data.some(t=>t!==p&&t.name===p.name)?' · '+id:'');
};
function names(s,arr,count=3){if(s.caseNote&&arr.length>=5&&arr.every((id,i)=>i===0||Number(id.slice(1))===Number(arr[i-1].slice(1))+1))return '第 '+Number(arr[0].slice(1))+' 至 '+Number(arr[arr.length-1].slice(1))+' 项';return arr.length?arr.slice(0,count).map(id=>short(fullName(s,id),12)).join('、')+(arr.length>count?'等 '+arr.length+' 条':''):'无';}
function origin(s){
 const m=s.ctx;
 const label=s.formEdited?'输入有改动 · 还没应用':s.pending?'正在本机读这句话…':
    m.source==='manual'?(s.k==='out'?'需要手选动作':'你指定了动作'):
    m.source==='example'?'内置示例':s.ctx.fallback?'规则匹配 · 模型未加载':
    ({hybrid:'本机语义匹配',action:'原句中的动作',rule:'动作规则',lex:'文字匹配',neural:'本机语义匹配'})[m.source]||'文字匹配';
 const trace=$('origin');trace.replaceChildren(icon(s.pending?'reset':m.source==='hybrid'?'spark':'info'),h('span','',label+(s.pending||s.formEdited||s.k==='out'?'':' · '+E.specs[s.k].short)));
 trace.classList.toggle('loading',s.pending);
 trace.title='看看这句话如何匹配到当前动作';
 $('under').hidden=!!s.which;
 $('edit').hidden=!!s.which;
 $('compare').disabled=false;
}
function heading(title,sub,top){
 const el=h('h1','',title);el.tabIndex=-1;el.id='heading';
 return h('div','headline',top||null,el,h('p','sub',sub));
}
function rowGroup(m,k,ids){
 const box=h('div','people');
 if(!ids.length)box.append(h('div','nobody',icon('minus'),'空名单'));
 for(const id of ids.slice(0,5)){
  const p=m.data.findIndex(r=>r.id===id),name=fullName(m,id);
  const born=h('span','face',portrait(p),h('i','tick',icon('check')));
  const nameKey=m.data[p].name;
  const dup=m.data.some((t,i)=>p!==i&&short(t.name,5)===short(nameKey,5));
  const node=h('div','person',born,h('span','person-name',short(nameKey,6)),dup?h('small','pid',id):null);node.title=name+' · '+id;
  box.append(node);
 }
 if(ids.length>5){const b=button('list-'+k,'more','+'+(ids.length-5));b.setAttribute('aria-label','查看另外 '+(ids.length-5)+' 条');box.append(b);}
 return box;
}
function card(s,m,k){
 const spec=E.specs[m.k],ids=s.before?m.initial.checked:m[k];
 const box=h('section','ticket '+(k==='A'?'a':'b'));
 box.dataset.choice=k;
 const title=h('div','ctitle',h('span','monogram',k),h('h2','',spec[k]));
 const count=h('span','number',h('strong','',String(ids.length)),(m.k==='export'&&!s.before)||s.custom||s.caseNote?'条':'人');
 const view=button('list-'+k,'stat',count,icon('right'));view.title='查看完整编号和姓名';view.setAttribute('aria-label',spec[k]+'，查看 '+ids.length+' 条名单');
 box.append(h('div','cardtop',title,view));
 const preview=h('div','guest-area',rowGroup(m,k,ids));
 if(s.before)preview.append(h('small','pre-label','操作前 · 已勾选'));
 box.append(preview);
 const action=button('pick-'+k,'choose',s.before?spec.verb:'就按这个做',icon(s.before?'play':'arrow'));
 action.id='pick'+k;
 if(s.before)action.dataset.act='after';
 else action.setAttribute('aria-label','选择 '+k+'，'+spec[k]);
 box.append(h('div','perforation'),action);
 return box;
}
function controls(s,m){
 const before=button('before','seg','操作前'),after=button('after','seg',icon('play'),E.specs[s.k].verb+'后');
 before.setAttribute('aria-pressed',String(s.before));after.setAttribute('aria-pressed',String(!s.before));
 const roster=button('roster','plain roster',icon('roster'),s.custom?'改我的名单':'换我的名单');
 return h('div','bar-tools',h('div','segments',before,after),roster);
}
function intro(s,m){
 const first=m.initial.checked,p=m.size,eligible=m.available.length,visible=m.visible.length;
 const qty=x=>x+' '+(s.custom||s.caseNote?'条':'人');
 switch(s.k){
  case 'scope':return (s.custom?'符合且可选的共 ':'候补名单有 ')+qty(eligible)+'，每页 '+p+' 条。现在是第 '+m.page+' 页，可勾 '+qty(m.visible.filter(x=>m.available.includes(x)).length)+'。';
  case 'turn':return '第 1 页勾了'+names(m,first)+'。现在翻到第 2 页，没有再点别的。';
  case 'stack':return '第 1 页勾了'+names(m,first)+'。翻到第 2 页，把这一页能选的都选上。';
  case 'hidden':return '先勾了'+names(m,first)+'。再缩小范围，'+names(m,first.filter(t=>!m.available.includes(t)))+'从列表里消失了。';
  case 'uncheck':return '两页共勾了 '+qty(first.length)+'。现在点掉第 2 页表头的勾。';
  case 'export':return '筛选后可选的有 '+qty(eligible)+'。只勾了'+names(m,first)+'，然后点导出。';
 }
}
function compare(s,m){
 const spec=E.specs[s.k],explicit=s.ctx.choice;
 const before=s.before;
 const bench=h('div','bench');
 let title=spec.question;
 if(s.k==='scope'&&m.page!==1)title='全选，会勾到别页吗？';
 if(!m.valid){
   bench.append(heading('这份名单还看不出差别',m.note));
   const panel=h('div','empty',h('p','',spec.trigger+'。只有当两种做法产生不同的名单，才需要在这里做选择。'),
     h('div','actions',button('roster','outline','改名单或每页条数'),button('sampleData','solid','用示例名单比较',icon('arrow'))));
   bench.append(panel);return bench;
 }
 if(explicit){
   const candidate=card(s,m,explicit),pan=h('div','known');
   const lab=h('span','kicker',icon('check'),'原话里已有范围');
   bench.append(heading('我的理解是“'+spec[explicit]+'”',intro(s,m),lab));
   const detail=h('div','readback',h('h2','','不用再选一次'),h('p','',spec.fixed),h('p','sub','确认这条就可以生成验收用例。识别有误时，也能打开两种行为再看。'),button('reopen','outline','比较另一种做法',icon('arrow')));
   candidate.querySelector('.choose').replaceChildren('确认并生成用例',icon('arrow'));
   bench.append(h('div','bar-tools',h('span','fine',spec.trigger),button('roster','plain roster',icon('roster'),'修改名单')));
   pan.append(candidate,detail);bench.append(pan);
   return bench;
 }
 bench.append(heading(title,s.caseNote||intro(s,m)));
 bench.append(controls(s,m),h('div','pair',card(s,m,'A'),card(s,m,'B')));
 const d=m.A.length>m.B.length?'A':'B',comp=d==='A'?'B':'A';
 const variation=h('div','diff-copy',h('span','delta',before?icon('play'):icon('plus')),
  h('span','',before?'两边从同一份勾选开始。':d+' 比 '+comp+' 多'+(s.k==='export'?'导出':'选中')+' ',before?button('after','link','试一下“'+spec.verb+'”'):h('strong','',names(m,m.diff,4))));
 const skip=button('partial','plain defer','这点先不定',icon('right'));skip.title='只验两边都要满足的要求';
 bench.append(h('div','difference',variation,skip));
 return bench;
}
function caseCode(result){
 const example=result.req.cases[0],people=result.expected.rules[0];
 return h('details','details',h('summary','','查看给开发者的第一条用例'),
  h('pre','',JSON.stringify({input:example,expected:people},null,2)));
}
function verdict(s){
 const r=s.decision;
 let actual=s.checkName==='mine'?s.actual:Pack.demo(r,s.checkName);
 if(s.caseNote&&s.checkName==='reported'){
   actual=structuredClone(r.left);
   const step=r.req.cases[0],onSecond=step.initial.rows.slice(10,11);
   actual.cases[0].ids=step.initial.checked.concat(onSecond.map(row=>row.id));
 }
 if(!actual)return h('p','sub','这个决定的结果为空，无法用相同人数替换成员。');
 const report=Check.check(r.expected,actual,s.checkName==='mine'&&!s.viewOnly);
 const result=h('div','verdict '+(report.passed?'passed':'failed'));
 let tag=report.passed?(report.partial?'共同要求通过':'已选约束通过'):'没有通过';
 if(report.status==='INCOMPLETE')tag='还缺提交名单';
 if(report.passed&&s.checkName==='mine'&&!report.submitted)tag=report.partial?'界面共同要求通过':'界面结果通过';
 const first=report.cases.find(c=>!c.ok);
 if(first?.front?.ok&&first?.back&&(!first.back.ok||first.drift))tag=s.k==='export'?'导出编号正确，提交名单有误':'勾选正确，提交名单有误';
 if(first?.id==='restored'&&first.front?.count===0)tag='手动导出正常，恢复勾选后却是空表';
 result.append(h('div','vtitle',icon(report.passed?'check':'x'),h('strong','',tag)));
 if(report.issues.length)result.append(h('p','',report.issues.slice(0,3).join(' ')));
 let details=0;
 const extraBox=h('details','details extra-fail',h('summary','','展开其他未通过的用例'));
 for(const row of report.cases){
  if(row.ok)continue;
  const name=r.req.cases.find(c=>c.id===row.id).name;
  if(row.drift&&row.front?.ok&&row.back?.ok){result.append(h('p','why',name+' · 提交名单和界面不同。',h('strong','', '少了 '+(row.drift.lost.join('、')||'无')+'，多了 '+(row.drift.gained.join('、')||'无'))));}
  for(const [key,t] of [['结果',row.front],['提交预览',row.back]]){
   if(!t||t.ok)continue;
   const show=a=>a.slice(0,4).map(id=>['this-list','restored'].includes(row.id)&&s.data.some(t=>t.id===id)?fullName(s,id)+' ('+id+')':short(id,12)).join('、')+(a.length>4?' 等 '+a.length+' 条':'');
   const text=[t.missing.length?'漏了 '+show(t.missing):'',t.extra.length?'多出 '+show(t.extra):'',t.repeat.length?'重复 '+show(t.repeat):''].filter(Boolean).join('，');
   (details?extraBox:result).append(h('p','why',name+' · '+key,h('strong','',text)));details++;
  }
 }
 if(details>1)result.append(extraBox);
 if(report.passed&&s.which==='open')result.append(h('p','',E.specs[s.k].other+'仍未决定。'));
 const good=report.cases.filter(c=>c.ok).length;
 result.append(h('p','footmsg','匹配 '+good+' / '+r.req.cases.length+' 例 · '+(report.submitted?'包含 '+report.submitted+' 份提交预览':report.status==='INCOMPLETE'?'未核实提交名单':'没有提交预览，只核对结果')));
 return result;
}
function decided(s,m){
 const r=s.decision,spec=E.specs[s.k],partial=s.which==='open';
 const box=h('section','decision');
 const back=button('back','plain back',icon('back'),'回到原句，重新选');
 const badge=partial?'保留分歧':'已选 '+s.which;
 box.append(h('div','decision-top',back,h('span','badgeline',icon('check'),badge)));
 const first=r.expected.rules[0];
 const title=partial?'只验两种做法都要满足的部分':spec[s.which];
 box.append(heading(title,partial?'通过仅表示满足共同要求。'+spec.other+'，暂时不定。':spec.trigger+'。'+spec.fixed));
 const left=h('section','sheet',h('div','sheet-top',h('h2','','第一条用例'),button('map','plain fine','对照编号',icon('right'))));
 for(const [key,cap] of [['must','必须有'],['never','不能有'],['undecided','暂不限制']]){
  if(!first[key].length&&key==='undecided')continue;
  left.append(h('div','constraint '+key,h('span','',cap),h('strong','',names(s,first[key],7))));
 }
 left.append(caseCode(r));
 const opt=h('div','tabrow');
 const swap=Pack.demo(r,'swap');
 for(const [key,cap] of [['pass',partial?'方案 A':'按约定'],['other',partial?'方案 B':'另一种'],['swap','同数换人'],['missing','故意出错'],['reported','只勾一条'],['restored','恢复后漏行']]){
  if(key==='restored'&&s.k!=='export'||key==='reported'&&!s.caseNote)continue;
  if(key==='swap'&&(!swap||s.caseNote||s.k==='export')||key==='missing'&&(s.caseNote||s.k==='export'||swap&&!partial))continue;
  const b=button('test-'+key,'tab',cap);b.setAttribute('aria-pressed',String(s.checkName===key));opt.append(b);
 }
 const demoNote=s.checkName==='restored'?'同一名单，换一种勾选方式':s.checkName==='mine'?'正在核对你提供的结果':s.checkName==='reported'?'模拟故障 · 第二页只勾了一条，假设第一页保留':
   s.k==='scope'&&s.checkName==='swap'&&s.which!=='B'?'报名表试跑 · 第一位移到队尾，仍按旧行号提交':
   s.k==='scope'&&['pass','other'].includes(s.checkName)?'报名表试跑 · 顺序变了，按固定编号提交':'模拟回传 · 没有调用真实系统';
 const right=h('section','sheet verify',h('div','sheet-top',h('h2','','验一次结果'),button('paste','plain fine',s.checkName==='mine'?'换一份回传':'用自己的结果',icon('right'))),
   opt,h('div','fine stamp',demoNote),verdict(s));
 box.append(h('div','pair final-pair',left,right));
 const copy=button('copy','outline',icon('copy'),'复制给 Agent'),down=button('zip','solid',icon('download'),'下载验收包');
 box.append(h('div','deliver',h('div','takeaway',h('strong','',r.req.cases.length+' 条用例和一个本地检查脚本'),h('span','sub','只保留编号和列表结构，省去原句与姓名。')),h('div','actions',copy,down)));
 box.append(h('div','microhelp',button('instructions','link','下载后怎么跑？'),h('span','fine',s.k==='scope'?'内附报名表函数 · Node.js 18.18+':'Node.js 18.18+ · 无需安装依赖')));
 return box;
}
function paint(focus=false){
 const s=state;
 origin(s);
 let content;
 if(s.k==='out'){
  content=h('section','bench',heading('这句话还不适合直接出题',s.ctx.reason||'试试写一个名单操作。'),h('div','empty',
   h('p','','如果你想比较成员范围，可以先选一个动作。其他需求不会自动生成测试。'),
   h('div','actions',button('topics','solid','自己选动作',icon('arrow')),button('examples','outline','看看现成例子'))));
 }else{
  const m=E.model(s.k,s.data,s.size,s.page,{previousCount:s.previous});s.page=m.page;s.m=m;
  content=s.which?decided(s,m):compare(s,m);
 }
 $('stage').replaceChildren(content);
 if(focus){$('heading')?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}
}
g.UI={$,h,button,notify,icon,short,fullName,names,state,paint,origin,portrait};
})(globalThis);
