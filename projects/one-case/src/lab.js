// Shared demo fixtures. keep this module self-contained so build.cjs can inline it.
'use strict';
function makeLab(engine,numberFns,numberRows) {
  function order(s){return s.split('-').at(-1);}
  const demos={
    order:{label:'订单编号',source:'自拟情景',kicker:'ORDER',seed:['CA-104','104'],
      title:'这条订单，编号取哪段？',intro:'三种规则都符合首例。选一个结果，看看它能挡住什么改动。',
      pool:['CA-291','CN-2-032','EU-5-009','JP-341','UK-05-111'],later:'US-17296',
      rules:[
        {name:'只取最后一段', fn:order},
        {name:'只去掉地区码', fn:s=>s.slice(s.indexOf('-')+1)},
        {name:'把数字连在一起', fn:s=>s.replace(/\D/g,'')}
      ],
      changes:[
        {label:'去掉每段开头的零',fn:(fn,s)=>fn(s.replace(/\d+/g,n=>String(Number(n))))},
        {label:'末段最多保留三位',fn:(fn,s)=>fn(s.replace(/\d+$/,n=>n.slice(-3)))}
      ]},
    number:{label:'数字分组',source:'虚构仓储示例',kicker:'NUMBER',seed:numberRows.example,
      title:'遇到四位数，怎么显示？',intro:'首例和接下来的两行都只有三位。这一行让四个程序有了分歧。',
      pool:numberRows.pool,later:'52706',
      rules:numberFns.map((fn,i)=>({name:['保留原文','取整','加千位分隔符','只留末三位'][i],fn})),
      changes:[
        {label:'只读取前三位',fn:(fn,s)=>fn(s.slice(0,3))},
        {label:'只读取前四位',fn:(fn,s)=>fn(s.slice(0,4))}
      ]}
  };
  function getCustom(x,y,pool){
    return {label:'我的数据',source:'本地规则枚举',kicker:'CUSTOM',seed:[x,y],pool,
      title:'这一行，你要哪个结果？',intro:'根据你给的首例，最多展示四种不同的处理方式。',
      rules:CaseKit.candidates(CaseKit.read({examples:[[x,y]],pool}))};
  }
  function query(d,method='first') {
    const position=engine.choose(d.rules,d.pool,method);
    const input=d.pool[position],options=[];
    if(position>=0)for(const rule of d.rules){
      const value=engine.run(rule,input);
      const existing=options.find(o=>o.value===value);
      if(existing)existing.rules.push(rule);
      else options.push({value,rules:[rule]});
    }
    return {position,input,options};
  }
  function trial(d,q,value,variant=0,extra=false){
    const rule=q.options.find(o=>o.value===value)?.rules[0];
    if(!rule)throw Error('No rule matches the chosen value');
    const fallback=q.options.find(o=>o.value!==value)?.rules[0];
    const change=d.changes?.[variant]??{label:'改用「'+fallback.name+'」',fn:(_,s)=>engine.run(fallback,s)};
    const pairs=[d.seed,[q.input,value]];
    if(extra && d.later)pairs.push([d.later,engine.run(rule,d.later)]);
    const rows=pairs.map(([x,y])=>({x,expected:y,actual:change.fn(rule.fn,x)}));
    const later=d.later?{x:d.later,expected:engine.run(rule,d.later),actual:change.fn(rule.fn,d.later)}:null;
    return {change:change.label,rows,later,blocked:rows.some(r=>r.actual!==r.expected)};
  }
  return {demos,query,trial,getCustom};
}
if(typeof module!=='undefined')module.exports=makeLab;
