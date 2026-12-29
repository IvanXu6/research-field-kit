'use strict';
// Closed integer boxes. All sets are masks of <=30 finite cases.
// The most demanding possible sets suffice because acceptable outcomes
// are intersected. Smaller compatible subsets inherit the same safe action.
const ProbeChoice=(()=>{
  const MAX=30, own=(o,k)=>Object.hasOwn(o,k);
  const fail=msg=>{throw new Error(msg)};
  const list=(a,n,m,tag)=>Array.isArray(a)&&a.length>=n&&a.length<=m?a:fail(tag+' 需有 '+n+' 至 '+m+' 项。');
  function text(s,tag){
    if(typeof s!=='string'||!s.trim()||s.trim()!==s||s.length>96||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(s))
      fail(tag+' 须为 1 至 96 个可见字符，首尾不留空格。');
    return s;
  }
  function object(o,keys,tag){
    if(!o||typeof o!=='object'||Array.isArray(o))fail(tag+' 需要对象。');
    for(const k of Object.keys(o))if(!keys.includes(k))fail(tag+' 中有未定义的字段 '+k);
  }
  function checkInt(x){
    if(!Number.isSafeInteger(x)||Math.abs(x)>1e9)fail('读数须为绝对值不超过 10⁹ 的整数。小数请统一单位后再输入。');
    return x;
  }
  function unique(items,tag){
    if(new Set(items).size!==items.length)fail(tag+' 有重复。');
    return items;
  }
  function validate(input){
    object(input,['title','question','unit','probes','cases'],'任务');
    for(const k of ['title','question','unit'])if(own(input,k))text(input[k],k);
    list(input.probes,1,10,'测法');list(input.cases,1,MAX,'可能情况');
    const ids=unique(input.probes.map(p=>{
      object(p,['id','label','cost','columns'],'测法');
      text(p.id,'测法 ID');
      if(!/^[a-zA-Z][A-Za-z0-9_-]{0,31}$/.test(p.id)||p.id==='constructor'||p.id==='prototype'||p.id in Object.prototype)fail('测法 ID 须用字母开头，最多 32 个字母、数字、横线或下划线。');
      if(!Number.isInteger(p.cost)||p.cost<1||p.cost>1000000)fail('每种测法的代价须为 1 至 1000000 的整数。');
      if(own(p,'label'))text(p.label,'测法名称');
      if(own(p,'columns'))unique(list(p.columns,1,24,'列名').map(c=>text(c,'列名')),'列名');
      return p.id;
    }),'测法 ID');
    const dim=input.probes.map(p=>p.columns?.length);
    unique(input.cases.map(c=>{
      object(c,['id','actions','readings'],'情况');
      text(c.id,'情况 ID');
      unique(list(c.actions,1,20,'可行处理').map(a=>text(a,'可行处理')),'可行处理');
      object(c.readings,ids,'各测法的读数');
      for(const [k,id] of ids.entries()){
        if(!own(c.readings,id))fail(c.id+' 缺少 '+id+' 的读数。');
        const box=list(c.readings[id],1,24,'读数');
        if(dim[k]!=null&&dim[k]!==box.length)fail(id+' 的列数不一致。');
        dim[k]=box.length;
        for(const v of box){
          list(v,2,2,'上下界');
          if(checkInt(v[0])>checkInt(v[1]))fail('读数下界不能超过上界。');
        }
      }
      return c.id;
    }),'情况 ID');
    return dim;
  }
  function analyse(input,observations={}){
    const dimensions=validate(input),{probes,cases}=input, ids=probes.map(p=>p.id);
    object(observations,ids,'实测');
    if(Object.keys(observations).length>2)fail('一次任务最多填两种实测。');
    const n=cases.length, rows=cases.map((_,i)=>i), all=(1<<n)-1;
    const indices=m=>rows.filter(i=>m&(1<<i));
    const names=m=>indices(m).map(i=>cases[i].id);
    const actions=m=>{
      if(!m)return [];
      const subset=indices(m);
      return cases[subset[0]].actions.filter(a=>subset.every(i=>cases[i].actions.includes(a)));
    };
    const supports=(c,id,v)=>v.every((x,k)=>x>=c.readings[id][k][0]&&x<=c.readings[id][k][1]);
    let remaining=all;
    const seen=Object.keys(observations);
    for(const id of seen){
      const v=observations[id],size=dimensions[ids.indexOf(id)];
      list(v,size,size,'实测 '+id).forEach(checkInt);
      for(const i of rows)if(!supports(cases[i],id,v))remaining&=~(1<<i);
    }
    const valid=actions(remaining),available=probes.filter(p=>!seen.includes(p.id));
    const base={format:'probe-choice/v1',used:seen,spent:probes.reduce((a,p)=>a+(seen.includes(p.id)?p.cost:0),0),
      possible:names(remaining),actions:valid,choice:null,single:[],fixed:[],adaptive:[]};
    if(!remaining)return {...base,status:'outside'};
    if(valid.length)return {...base,status:'decide'};
    if(seen.length===2||!available.length)return {...base,status:'unresolved'};
    let budget=3500000;
    function spend(){if(--budget<0)fail('区间组合太多。按已知条件缩小可能范围后重试。未计算出判断。');}
    function largest(masks){
      const result=[];
      for(const m of masks){
        if(!m)continue;
        let subset=false;
        for(let j=result.length-1;j>=0;j--){
          spend();const prev=result[j],common=m&prev;
          if(common===m){subset=true;break;}
          if(common===prev)result.splice(j,1);
        }
        if(!subset)result.push(m);
        if(result.length>2400)fail('同时相容的分组过多，请缩小范围。未计算出判断。');
      }
      return result;
    }
    function maxSets(id){
      let groups=[remaining];
      const cols=dimensions[ids.indexOf(id)],ind=indices(remaining);
      for(let k=0;k<cols;k++){
        const intervals=cases.map(c=>c.readings[id][k]);
        // For any joint reading, move its k-th coordinate to the largest
        // lower endpoint among the cases it supports. None are lost.
        const axis=largest(ind.map(i=>{
          const x=intervals[i][0];
          return ind.reduce((m,j)=>m|(intervals[j][0]<=x&&x<=intervals[j][1]?1<<j:0),0);
        }));
        const next=new Set();
        for(const a of groups)for(const b of axis){spend();if(a&b)next.add(a&b);}
        groups=largest(next);
      }
      return groups;
    }
    // Produce a concrete vector, including closed-interval endpoint ties.
    function witness(mask,path){
      const ii=indices(mask);
      return {cases:names(mask),values:Object.fromEntries(path.map(id=>[id,cases[ii[0]].readings[id].map((_,k)=>Math.max(...ii.map(i=>cases[i].readings[id][k][0])))]))};
    }
    const groups=new Map(available.map(p=>[p.id,maxSets(p.id)]));
    const bad=m=>m!==0&&!actions(m).length;
    const clash=(m,id)=>{
      for(const b of groups.get(id)){spend();if(bad(m&b))return m&b;}
      return 0;
    };
    const cheaper=(a,b)=>a.cost-b.cost||ids.indexOf(a.id)-ids.indexOf(b.id);
    const options=[...available].sort(cheaper);
    let best=null;
    function offer(o){
      if(!best||o.cost<best.cost||(o.cost===best.cost&&o.steps<best.steps))best=o;
    }
    for(const p of options){
      const forbidden=groups.get(p.id).filter(bad);
      const row={id:p.id,cost:p.cost,works:!forbidden.length,ambiguous_maximal_sets:forbidden.length,example:forbidden.length?witness(forbidden[0],[p.id]):null};
      base.single.push(row);
      if(row.works)offer({first:p.id,cost:p.cost,steps:1});
    }
    if(!seen.length){
      for(let i=0;i<options.length;i++)for(const q of options.slice(i+1)){
        const p=options[i],path=[p.id,q.id];
        let collision=0;
        for(const m of groups.get(p.id)){if((collision=clash(m,q.id)))break;}
        base.fixed.push({probes:path,cost:p.cost+q.cost,works:!collision,example:collision?witness(collision,path):null});
      }
      for(const p of options){
        let worst=0,unresolved=null;
        const rules=[];
        for(const m of groups.get(p.id)){
          const common=actions(m);
          if(common.length){
            rules.push({cases:names(m),actions:common,next:null});
            continue;
          }
          const q=options.find(x=>x.id!==p.id&&!clash(m,x.id));
          if(!q){
            unresolved=witness(m,[p.id]);
            unresolved.second=options.filter(x=>x.id!==p.id).map(x=>witness(clash(m,x.id),[p.id,x.id]));
            for(const w of unresolved.second)w.values[p.id]=unresolved.values[p.id];
            break;
          }
          worst=Math.max(worst,q.cost);
          rules.push({cases:names(m),actions:[],next:q.id});
        }
        base.adaptive.push({first:p.id,cost:unresolved?null:p.cost+worst,works:!unresolved,example:unresolved,rules:unresolved?[]:rules});
        if(!unresolved)offer({first:p.id,cost:p.cost+worst,steps:worst?2:1});
      }
    }
    return {...base,status:best?'measure':'unresolved',choice:best};
  }
  return {validate,analyse};
})();
if(typeof module==='object'&&module.exports)module.exports=ProbeChoice;
else globalThis.ProbeChoice=ProbeChoice;
