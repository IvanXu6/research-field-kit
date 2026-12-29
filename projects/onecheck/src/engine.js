/* State machine for an ordered filtered list. There is no network and no backend.
   The right to choose a policy belongs to the person using the demo. */
(function(g){
'use strict';
const specs={
 scope:{short:'全选范围',action:'selectHeader',verb:'点全选',trigger:'点击表头全选',question:'全选，会勾到下一页吗？',A:'只勾本页',B:'跨页全选',other:'本页以外、仍符合筛选的记录是否选中',fixed:'当前页可选项都选中。已筛掉和不可选的记录不加入。',example:'我想给等候入场的那批人一起打勾，方便发短信。'},
 turn:{short:'翻页保留',action:'nextPage',verb:'翻到下一页',trigger:'从第一页翻到第二页',question:'翻页后，上一页的勾还在吗？',A:'保留已选',B:'清空已选',other:'翻页时保留还是清空上一页的勾选',fixed:'翻页本身不会新增选择。',example:'我先圈了三个人，往后翻一页，原来的还算吗？'},
 stack:{short:'第二次全选',action:'selectPage',verb:'勾满这一页',trigger:'第一页已有选择，在第二页点选本页',question:'再选一页，之前选的还算吗？',A:'加上这一页',B:'只留这一页',other:'之前选好的记录是否保留',fixed:'第二页可选项都要勾上，不带入其他未选项。',example:'第一页选了几个，第二页又点了全选，之前选的还要吗？'},
 hidden:{short:'改变筛选',action:'applyFilter',verb:'收窄筛选',trigger:'已经勾选一些记录，再缩小筛选范围',question:'筛掉的人，还在已选名单里吗？',A:'保留被隐藏的勾',B:'移除被隐藏的勾',other:'之前选中、现在被隐藏的记录是否保留',fixed:'仍然匹配的已选项保留。原来没选的不会被加入。',example:'选人时打勾后改成只看周六，周日那位还算吗？'},
 uncheck:{short:'取消全选',action:'uncheckHeader',verb:'点掉表头的勾',trigger:'第一页与第二页都有勾选，取消第二页的表头勾选',question:'取消这一页，别页也要清空吗？',A:'只取消本页',B:'清空所有页',other:'其他页原本选中的记录是否保留',fixed:'当前页勾选全部清除。原本没有选中的仍不选。',example:'取消全选的时候别把上一页也取消。'},
 export:{short:'导出范围',action:'export',verb:'点导出',trigger:'已勾选部分符合条件的记录，点击导出',question:'导出时，没打勾的也带上吗？',A:'只导出已选',B:'导出所有匹配项',other:'未勾选但仍匹配的可选记录是否导出',fixed:'已勾选的都应导出，筛选外和不可选项不导出。',example:'我给两位同事打了钩，另存一份电子表格会拿到几行？'}
};
const cases=Object.keys(specs);
function rows(groups){
 const list=[];
 for(const [index,set] of groups.entries()){
   for(const name0 of set){
    const name=String(name0).trim();
    if(!name)continue;
    if(Array.from(name).length>48||/[\u0000-\u001F\u202A-\u202E\u2066-\u2069]/u.test(name))throw Error('每个名称请用不超过 48 个字的一行普通文字。');
    const id='R'+String(list.length+1).padStart(2,'0');
    list.push({id,name,match:index!==1,locked:index===2});
   }
 }
 if(!list.length||list.length>60)throw Error('放入 1 至 60 条试用记录即可。');
 return list;
}
function example(){
 return rows([['A 号','B 号','C 号','D 号','E 号'],['F 号'],['G 号']]);
}
function model(k,data,size=2,pageNumber=1,config={}){
 if(!cases.includes(k)||!Number.isInteger(size)||size<1||size>60)throw Error('请选择有效的动作或每页条数。');
 const eligible=data.filter(t=>t.match&&!t.locked),hidden=data.filter(t=>!t.match&&!t.locked);
 const matching=data.filter(t=>t.match);
 const max=Math.max(1,Math.ceil(matching.length/size));
 const page=k==='scope'?Math.min(Math.max(pageNumber,1),max):['stack','uncheck'].includes(k)?2:1;
 const at=p=>matching.slice(size*(p-1),size*p);
 const first=at(1).filter(t=>!t.locked),shown=at(page).filter(t=>!t.locked);
 const ids=list=>list.map(r=>r.id);
 let checked=[];
 const fail=note=>({k,size,page,max,valid:false,note,data,initial:null,A:[],B:[],diff:[]});
 if(!eligible.length)return fail('需要至少一条符合筛选且可以勾选的记录。');
 if(k==='scope'&&!shown.length)return fail('这一页没有可选项，换一页或调整名单。');
 if(['turn','uncheck','stack'].includes(k)){
   if(max<2||!at(2).some(t=>!t.locked)||!first.length)return fail('这个动作需要前两页都有可选项。调小每页条数，或在名单里加一条符合条件的记录。');
   if(config.previousCount!=null&&(!Number.isInteger(config.previousCount)||config.previousCount<1||config.previousCount>first.length))return fail('第一页实际可勾 '+first.length+' 条。调整先勾条数，再试一次。');
   checked=ids(first.slice(0,config.previousCount??1));
   if(k==='uncheck')checked=checked.concat(ids(shown));
 }else if(k==='hidden'){
   if(!hidden.length)return fail('换个筛选条件，至少有一条已选记录要被隐藏。在名单的“筛选外”一栏加一条。');
   checked=ids([eligible[0],hidden[0]]);
 }else if(k==='export'){
   if(config.previousCount!=null&&(!Number.isInteger(config.previousCount)||config.previousCount<1||config.previousCount>eligible.length))return fail('符合条件的可选项只有 '+eligible.length+' 条。请调整先勾条数。');
   checked=ids(eligible.slice(0,config.previousCount??Math.max(1,Math.min(2,eligible.length-1))));
 }
 const initial={rows:data.map(({id,match,locked})=>({id,match,locked})),pageSize:size,page,filter:k==='hidden'?'all':'match',checked,source:config.source||'manual'};
 const input={initial,action:specs[k].action};
 const A=simulate(input,'A'),B=simulate(input,'B');
 const common=A.filter(x=>B.includes(x)),diff=[...A.filter(x=>!B.includes(x)),...B.filter(x=>!A.includes(x))];
 const forbidden=ids(data).filter(x=>!A.includes(x)&&!B.includes(x));
 const valid=diff.length>0;
 const note=valid?'':k==='export'?'所有能导出的记录都已勾选。再加一个未勾的匹配项，才看得出区别。':'两种做法会选中同一批记录。调小每页条数，或增加符合条件的记录，再比较。';
 return {k,size,page,max,valid,note,data,initial,input,visible:ids(at(page)),available:ids(eligible),A,B,common,diff,forbidden};
}
function simulate({initial:i,action},side){
 if(!['A','B'].includes(side))throw Error('未指定方案。');
 const all=i.rows.filter(t=>t.match),matches=all.filter(t=>!t.locked).map(t=>t.id);
 const page=all.slice((i.page-1)*i.pageSize,i.page*i.pageSize).filter(t=>!t.locked).map(t=>t.id);
 let ids;
 switch(action){
  case 'selectHeader':ids=side==='A'?page:matches;break;
  case 'nextPage':ids=side==='A'?i.checked:[];break;
  case 'selectPage':ids=side==='A'?[...i.checked,...page]:page;break;
  case 'applyFilter':ids=side==='A'?i.checked:i.checked.filter(id=>matches.includes(id));break;
  case 'uncheckHeader':ids=side==='A'?i.checked.filter(id=>!page.includes(id)):[];break;
  case 'export':ids=side==='A'?i.checked:matches;break;
  default:throw Error('未知动作。');
 }
 const chosen=new Set(ids);
 return i.rows.filter(t=>!t.locked&&chosen.has(t.id)).map(t=>t.id);
}
// Smallest distinguishing fixture in the declared family. No data from the user is added to it.
function tiny(k){
 let tries=0;
 for(let n=1;n<=5;n++)for(let hidden=0;hidden<n;hidden++)for(let size=1;size<=n;size++){
  const data=Array.from({length:n},(_,idx)=>({id:'M'+(idx+1),name:'示例 '+(idx+1),match:idx<n-hidden,locked:false}));
  const m=model(k,data,size,1);tries++;
  if(m.valid)return {m,tries};
 }
 throw Error('没有可区分的例子。');
}
function contract(m,side){
 if(!m.valid||!['A','B','open'].includes(side))throw Error('需要先区分两种结果再选择。');
 const k=m.k,s=specs[k],open=side==='open',mini=tiny(k);
 const more=[
  {id:'T-18',name:'甲',match:true,locked:false},
  {id:'T-91',name:'乙',match:false,locked:false},
  {id:'T-07',name:'丙',match:true,locked:true},
  {id:'T-61',name:'丁',match:true,locked:false},
  {id:'T-32',name:'戊',match:true,locked:false},
  {id:'T-04',name:'己',match:true,locked:false},
  {id:'T-42',name:'庚',match:true,locked:false},
  {id:'T-09',name:'辛',match:true,locked:false}
 ];
 const mix=model(k,more,3,k==='scope'?2:1,{previousCount:2});
 const definitions=[['this-list','当前名单',m],['minimal','最小分歧',mini.m],['mixed','筛选和不可选项',mix]];
 if(k==='export'){
   const restored=model(k,m.data,m.size,1,{source:'restored',previousCount:m.initial.checked.length});
   definitions.push(['restored','程序恢复相同勾选',restored]);
 }
 const inputs=[],rules=[],left=[],right=[];
 for(const [id,name,trial] of definitions){
   if(!trial.valid)throw Error('用例无法区分两种行为。');
   inputs.push({id,name,...trial.input});
   const must=open?trial.common:trial[side];
   const never=open?trial.forbidden:trial.initial.rows.map(t=>t.id).filter(x=>!must.includes(x));
   rules.push({id,must,never,undecided:open?trial.diff:[]});
   left.push({id,ids:trial.A});right.push({id,ids:trial.B});
 }
 const choice=open?'只验共同要求':s[side];
 const req={schema:'onecheck/1',topic:k,decision:side,choice,description:s.trigger+'。'+s.fixed+(open?' 暂不决定'+s.other+'。':' 采用“'+choice+'”。'),measure:k==='export'?'exportedIds':'selectedIds',cases:inputs};
 const expected={schema:'onecheck/1',topic:k,decision:side,rules};
 return {req,expected,left:{cases:left},right:{cases:right},minimalSearch:mini.tries};
}
const api={specs,cases,rows,example,model,simulate,tiny,contract};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.Scene=api;
})(globalThis);