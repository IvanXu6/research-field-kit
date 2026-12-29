// A single rule engine for Node and the offline page. Data is always a string, never code.
'use strict';
const Probe = (() => {
  function run(rule, x) {
    try {
      const value=rule.fn(x);
      return (typeof value==='string') ? value : null;
    } catch { return null; }
  }
  function choose(rules,pool,method='split') {
    if (!rules.length || !pool.length || method==='guess') return -1;
    if (method==='next') return 0;
    let best=-1, bestScore=0;
    for(let i=0;i<pool.length;i++){
      const values=rules.map(r=>run(r,pool[i]));
      let score=0;
      for(let a=1;a<values.length;a++)
        for(let b=0;b<a;b++) if(values[a]!==values[b]) score++;
      if (score>bestScore) {
        best=i;bestScore=score;
        if (method==='first') break;
      }
    }
    return best;
  }
  function unique(rules,pool,limit=Infinity) {
    const seen=new Set(),out=[];
    for(const r of rules) {
      const sig=JSON.stringify(pool.map(x=>run(r,x)));
      if(!seen.has(sig)) {
        seen.add(sig);out.push(r);
        if(out.length>=limit)break;
      }
    }
    return out;
  }
  // A small I/O synthesizer. Ordered before scoring. No corpus-specific IDs or labels.
  function fit(x,y) {
    const rules=[];
    function add(name,fn) {
      const rule={name,fn};
      if(run(rule,x)===y)rules.push(rule);
    }
    add('原样保留',s=>s);
    add('去除首尾空白',s=>s.trim());
    add('转小写',s=>s.toLowerCase());
    add('转大写',s=>s.toUpperCase());
    add('合并空白',s=>s.trim().replace(/\s+/gu,' '));
    add('去掉空白',s=>s.replace(/\s/gu,''));
    add('只留数字',s=>s.replace(/\D/g,''));
    add('只留字母',s=>s.replace(/[^\p{L}]/gu,''));
    add('取首字母组合',s=>s.trim().split(/\s+/u).map(t=>t[0]).join(''));
    add('小写首字母加点',s=>s.trim().split(/\s+/u).map(t=>t[0]?.toLowerCase()+'.').join(''));
    const kinds=[
      ['词',s=>s.trim().split(/\s+/u)],
      ['数字段',s=>s.match(/\d+/g)||[]],
      ['字母段',s=>s.match(/\p{L}+/gu)||[]],
      ['字母或数字段',s=>s.match(/[\p{L}\d]+/gu)||[]]
    ];
    const marks=Array.from(new Set(x.match(/[^\p{L}\d\s]/gu)||[])).slice(0,8);
    for(const ch of marks) {
      const label='“'+ch+'”';
      const take=s=>s.split(ch);
      add('首个'+label+'之后',s=>take(s).slice(1).join(ch));
      add('末个'+label+'之后',s=>take(s).at(-1));
      add('首个'+label+'之前',s=>take(s)[0]);
      add('末个'+label+'之前',s=>take(s).slice(0,-1).join(ch));
      add('去掉'+label,s=>take(s).join(''));
      kinds.push([label+'分段',take]);
    }
    for (const [label,parts] of kinds) {
      const n=parts(x).length;
      const indices=new Set([0,-1,...Array.from({length:Math.min(n,8)},(_,i)=>i)]);
      for(const i of indices) {
        const part=s=>(parts(s).at(i)??'').trim();
        const desc=i<0?'最后一'+label:'第 '+(i+1)+' '+label;
        add(desc,part);
        add(desc+' · 小写',s=>part(s).toLowerCase());
        add(desc+' · 大写',s=>part(s).toUpperCase());
        if(y.length>0 && y.length<=12 && part(x).length>=y.length){
          add(desc+' · 前 '+y.length+' 位',s=>part(s).slice(0,y.length));
          add(desc+' · 后 '+y.length+' 位',s=>part(s).slice(-y.length));
        }
        if(/^\d+$/.test(part(x))) add(desc+' · 去前导零',s=>part(s).replace(/^0+(?=\d)/,''));
      }
    }
    // Numeric rules including padding, grouping, truncation, scaling and intervals.
    if (/^[+-]?\d+(?:\.\d+)?$/.test(x.trim())) {
      const num=(description,f)=>add(description,s=>Number.isFinite(+s)?String(f(+s)):s);
      num('默认数字格式',a=>a);
      num('千位分组',a=>a.toLocaleString('en-US'));
      for (const k of [1,10,100,1000,0.1,0.01,0.001]) {
        num('乘 '+k,a=>a*k);
        for (const decimals of [0,1,2,3,4])num('乘 '+k+' 保留 '+decimals+' 位',a=>(a*k).toFixed(decimals));
      }
      for(const width of [1,2,5,10,20,25,50,100,500,1000]) {
        for(const how of ['round','floor','ceil','trunc'])num(how+' × '+width,a=>Math[how](a/width)*width);
        num('分组宽度 '+width,a=>{const start=Math.floor(a/width)*width;return start+'-'+(start+width);});
      }
    }
    // Date and clock token reorders, no Date.parse or machine locale defaults.
    for(const join of ['-', '/', '.', ':', ' ', '']) {
      for(const order of [[1,0],[0,1],[1,0,2],[2,1,0],[2,0,1],[0,1,2]]) {
        for(const padded of [false,true]){
          const fmt=s=>{
            const v=s.match(/\d+/g)||[];
            return order.map(i=>padded?(v[i]||'').padStart(2,'0'):(v[i]||'')).join(join);
          };
          add((padded?'补零 ':'')+'数字段 '+order.map(i=>i+1).join(join),fmt);
        }
      }
    }
    if (/^\d{1,2}:\d\d/.test(x)) {
      const read=s=>{const [,a,b]=s.match(/^(\d{1,2}):(\d\d)/);return (+a*60)+(+b);};
      for (const width of [5,10,15,30,60,120]) {
        for(const padded of [false,true]){
          const fmt=t=>(padded?String(Math.floor(t/60)%24).padStart(2,'0'):Math.floor(t/60)%24)+':'+String(t%60).padStart(2,'0');
          add('时间段 '+width+(padded?' 补零':''),s=>{const lo=Math.floor(read(s)/width)*width;return fmt(lo)+'-'+fmt(lo+width);});
          add('就近 '+width+' 分钟'+(padded?' 补零':''),s=>fmt(Math.round(read(s)/width)*width));
        }
      }
    }
    // Constant-width and anchored slices are legitimate but intentionally low-priority.
    if(y.length && x.includes(y)){
      const starts=new Set([x.indexOf(y),x.lastIndexOf(y)]);
      for(const a of starts) {
        const b=x.length-a-y.length;
        add('固定截取 '+(a+1)+' 至 '+(a+y.length),s=>s.slice(a,a+y.length));
        add('去头 '+a+' 去尾 '+b,s=>s.slice(a,b?-b:undefined));
        add('从末尾回数 '+(b+y.length)+' 位取 '+y.length+' 位',s=>s.slice(-b-y.length,b?-b:undefined));
      }
    }
    return rules;
  }
  return {run,choose,unique,fit};
})();
if(typeof module!=='undefined')module.exports=Probe;
