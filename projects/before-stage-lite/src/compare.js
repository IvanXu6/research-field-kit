/* 上台之前 · 字幕版。关键词定位、数字规范化和时间窗口规则。 */
(function(root, build) {
  const api=build();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.StageCompare=api;
})(globalThis,function(){
  'use strict';
  const DIGITS = {零:0,〇:0,一:1,二:2,两:2,兩:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
  const MULT = {十:10,百:100,千:1000,万:10000,萬:10000,亿:1e8,億:1e8};
  const zh = '[零〇一二两兩三四五六七八九十百千万萬亿億]';
  const baseUnits = '个百分点|毫秒钟?|分钟|秒钟|人次|个点|%|ms|秒|小时|天|年|月|周|人|名|次|组|轮|台|场|点|个|项|笔|条|份|题|页|只|段|家|例|本|种|位|张|元|倍|分|万|亿|岁|毫升|米|公里|帧|篇|套|块|支|瓶|枚|核|票|件|座|所|kb|gb|mb|毫安|毫瓦|毫米|fps|kwh|hz';
  const arabic = /-?\d+(?:\.\d+)?/g;
  const unitPattern = new RegExp('^(?:'+baseUnits+'|日|s(?:ec)?(?![a-z]))','i');
  const mapChars = {裡:'里',裏:'里',為:'为',這:'这',圖:'图',個:'个',詞:'词',說:'说',點:'点',張:'张',隻:'只',測:'测',較:'较',見:'见',腦:'脑',著:'着',樣:'样',讓:'让',項:'项',數:'数',萬:'万',億:'亿',臺:'台',輪:'轮',條:'条',筆:'笔',頁:'页',組:'组',達:'达',檔:'档',頭:'头',畫:'画',觀:'观',鐘:'钟',時:'时',間:'间',體:'体',還:'还',沒:'没',後:'后',開:'开',題:'题',車:'车',雙:'双',書:'书',機:'机',驗:'验',應:'应',來:'来',實:'实',過:'过',轉:'转',課:'课',險:'险',據:'据',質:'质',資:'资'};
  function numberString(s){
    const [whole,fraction]=s.split(/[点點]/);
    if(!whole)return s;
    let result='';
    if(!/[十百千万萬亿億]/u.test(whole)){
      result = [...whole].map(c=>DIGITS[c]??c).join('');
    }else{
      let all=0,block=0,digit=null;
      for (const c of whole){
        if(c in DIGITS) {digit=DIGITS[c];continue;}
        const m=MULT[c];
        if(!m)return s;
        if(m>=10000){all+=(block+(digit??0)||1)*m;digit=null;block=0;}
        else{block+=(digit??1)*m;digit=null;}
      }
      result=String(all+block+(digit??0));
    }
    if(fraction)result+='.'+[...fraction].map(c=>DIGITS[c]??c).join('');
    return result;
  }
  function canonical(value){
    let s=String(value??'').normalize('NFKC').toLowerCase().replace(/[\u3400-\u9fff]/gu,c=>mapChars[c]||c);
    s=s.replace(/(\d),(?=\d{3}(?!\d))/g,'$1')
       .replace(/(\d)\s*(milliseconds?|msecs?|ms|毫秒钟?)(?![a-z])/gi,'$1毫秒')
       .replace(/(\d)\s*(?:seconds?|secs?|s|秒钟)(?![a-z])/gi,'$1秒')
       .replace(/(\d)\s+%/g,'$1%').replace(/(\d)\s*percent\b/gi,'$1%');
    s=s.replace(new RegExp('百分之('+zh+'+(?:点'+zh+'+)?|\\d+(?:\\.\\d+)?)','g'),(_,n)=>numberString(n)+'%');
    s=s.replace(new RegExp(zh+'+(?:点[零〇一二三四五六七八九]+)?','gu'),(n,i,all)=>{
      const next=all.slice(i+n.length);
      if(n.length>1 || n==='十'||unitPattern.test(next)||/^(?:到|至|%)/.test(next)||n===all)return numberString(n);
      return n;
    });
    return s.replace(/负(?=\d)/g,'-').replace(/(\d)毫秒钟/g,'$1毫秒').replace(/(\d)秒钟/g,'$1秒')
      .replace(/(\d)\s+(?=[\u3400-\u9fff%])/g,'$1').replace(/[“”‘’"'（）()「」《》【】\s]+/gu,' ')
      .replace(/(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff\d])/gu,'').replace(/[，。！？：；,!?;:]/gu,' ').trim();
  }
  function occurrence(s,word){
    if(!word)return -1;
    for(let i=s.indexOf(word);i>=0;i=s.indexOf(word,i+1)){
      const left=s.slice(0,i),right=s.slice(i+word.length);
      if(/^\d/.test(word)&&/(?:\d|\d\.|-)$/.test(left))continue;
      if(/\d$/.test(word)&&/^(?:\d|\.\d)/.test(right))continue;
      if(/^[a-z]/.test(word)&&/[a-z]/.test(left.slice(-1)))continue;
      if(/[a-z]$/.test(word)&&/[a-z]/.test(right[0]||''))continue;
      return i;
    }
    return -1;
  }
  function numbers(s){
    return Array.from(s.matchAll(arabic),m=>m[0]+(s.slice(m.index+m[0].length).match(unitPattern)?.[0]||''));
  }
  function prepare(goal){
    const label=String(goal.label||'').trim(),keys=String(goal.keys||'').trim();
    const terms=[];
    function add(raw){
      const name=raw.trim();
      const options=[...new Set(name.split(/[／/]/u).map(canonical).filter(Boolean))];
      if(options.length && !terms.some(t=>t.options.some(x=>options.includes(x)))) {
        terms.push({name,options,numeric:options.some(x=>/\d/.test(x))});
      }
    }
    keys.split(/[,，、;；|｜\n]/u).forEach(add);
    const question=canonical(label);
    // “我做过一个项目”里的“一个”通常不值得单列。用户指定的词仍按原样找。
    const automatic=canonical(label.replace(/(?<![零〇一二两兩三四五六七八九十百千万萬亿億第])一(?:个|個|种|種|位|份|点|點|张|張|条|條|次|段|场|家|组|組|些)(?![零〇一二三四五六七八九])/g,' '));
    for(const n of numbers(automatic)){
      if(!terms.some(t=>t.options.some(x=>occurrence(x,n)>=0))) add(n);
    }
    const query=label+terms.filter(t=>!t.options.some(x=>occurrence(question,x)>=0))
      .map(t=>' '+t.name.split(/[／/]/)[0]).join('');
    return {label,keys,question,terms,query};
  }
  function gramSet(str){
    const words=str.match(/[a-z]+|\d+(?:\.\d+)?%?|[\u3400-\u9fff]+/gu)||[];
    const result=new Set();
    for(const word of words) {
      if(!/[\u3400-\u9fff]/u.test(word)||word.length<2) result.add(word);
      else for(let i=0;i<word.length-1;i++)result.add(word.slice(i,i+2));
    }
    return result;
  }
  function lexical(q,s){
    const a=gramSet(q),b=gramSet(s);
    if(!a.size||!b.size)return 0;
    let hits=0;
    for(const x of a)if(b.has(x))hits++;
    return 2*hits/(a.size+b.size);
  }
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
  const lineText=x=>x.edit??x.text;
  const round=x=>Math.round(x*1000)/1000;
  function match(s,term){
    let best=-1;
    for(const option of term.options){
      const i=occurrence(s,option);
      if(i>=0&&(best<0||i<best))best=i;
    }
    return best;
  }
  function ranked(goal,lines) {
    // 逐句检索。词面接近只是线索，数字和关键词另外核对。
    const rows=lines.map((line,i)=>{
      const s=canonical(lineText(line)),lex=lexical(canonical(goal.query),s);
      const hits=goal.terms.map(t=>match(s,t));
      return {i,s,lex,hits,relevance:lex};
    });
    // 如果提问本身是一段完整原话，先跳到那里。
    const whole=canonical(goal.query);
    const order=rows.slice().sort((a,b)=>{
      const exactA=occurrence(a.s,whole)>=0,exactB=occurrence(b.s,whole)>=0;
      if(exactA&&exactB)return a.i-b.i;
      if(exactA!==exactB)return exactB?1:-1;
      return b.relevance-a.relevance||a.i-b.i;
    });
    return {rows,order};
  }
  function chooseWindow(goal,lines,rows) {
    let best=null;
    for(const row of rows){
      if(!row.hits.some(i=>i>=0))continue;
      const first=row.i,inside=[];
      for(let end=first; end<Math.min(rows.length,first+4); end++){
        const span=lines[end].to-lines[first].from;
        if(end>first && (span>12 || (lines[end].from-lines[end-1].to)>4))break;
        const last=rows[end];
        inside.push(last);
        if(!last.hits.some(x=>x>=0))continue;
        const positions=goal.terms.map((_,j)=>{
          const r=inside.find(item=>item.hits[j]>=0);
          return r ? r.i*10000+r.hits[j] : -1;
        });
        const count=positions.filter(x=>x>=0).length;
        const keyScore=count*10+Math.max(...inside.filter(r=>r.hits.some(v=>v>=0)).map(r=>r.relevance))-.055*(end-first)-.003*span;
        if(!best||best.keyScore<keyScore)best={first,end,positions,count,keyScore};
      }
    }
    return best;
  }
  function risk(goal,lines,window) {
    const {first,end}=window;
    const text=lines.slice(first,end+1).map(lineText).join(' ');
    const canonicalText=canonical(text);
    const goalTokens=[goal.label,goal.keys].join(' ');
    const ordering=goalTokens.match(/(?:从|由|降至|降到|减少到|变为|提高到|升到|增至|升至|增到|→|->|from\s|to\s)/i);
    const ns=numbers(goal.question);
    if(ordering&&ns.length>=2&&occurrence(canonicalText,ns[0])>occurrence(canonicalText,ns[1])&&occurrence(canonicalText,ns[1])>=0)
      return {type:'order',cue:ns[0]+' → '+ns[1]};
    const neg=/(还没有|还没|尚未|没有(?:做|完成|测|实|验证|对比|上线|部署|拿到|达到|跑|提高|降|提升|证明|发布|实现)|并未|并没|并不是|不是|未能|没能|没测|没跑|没做|不代表|不能证明|没验证|无法|未验证|没达到|could not|not yet|didn['’]?t|have not|haven['’]?t|did not|wasn['’]?t|isn['’]?t)/i;
    const plan=/(计划|准备|预期|预计|估计|打算|目标是|希望|想要|如果|假如|争取|将会|将要|下(?:一)?步|有望|plann?ing to|plan to|will |going to|expect to|aim to|hope to)/i;
    for(const [type,re] of [['negative',neg],['plan',plan]]){
      const found=canonicalText.match(re);
      if(found&&!re.test(canonical(goalTokens)))return {type,cue:found[0].trim()};
    }
    return null;
  }
  // 以下选择优先核对的地方。找不到关键词时，试着用前后要点确定位置。
  function analyzePoint(input,lines) {
    const goal=prepare(input);
    const {rows,order}=ranked(goal,lines);
    const best=order[0],win=chooseWindow(goal,lines,rows);
    const found=goal.terms.map((t,j)=>({...t,indices:rows.filter(r=>r.hits[j]>=0).map(r=>r.i),local:!!win&&win.positions[j]>=0}));
    const missing=found.filter(t=>!t.indices.length);
    const nearby=found.filter(t=>t.local);
    let status='search',warning=null;
    const direct=best && (occurrence(best.s,canonical(goal.query))>=0||best.lex>=.16);
    const active=win || {first:best.i,end:best.i,positions:[]};
    if(found.length){
      if(missing.length)status='missing';
      else if(nearby.length<found.length)status='apart';
      else if(found.length>1 && lines[active.end].to-lines[active.first].from>12)status='long';
      else status='linked';
    }else if (direct)status='near';
    if(['linked','near','long'].includes(status)){
      warning=risk(goal,lines,active);
      if(warning)status='warning';
    }
    return {goal,status,warning,found,missing,nearby,first:active.first,end:active.end,
      matched:!!(win||direct),order,best,base:active,linked:!!(win&&nearby.length===found.length&&
      (found.length===1||lines[active.end].to-lines[active.first].from<=12))};
  }
  function excerpt(lines,duration,first,end,around=false) {
    first=clamp(first,0,lines.length-1);end=clamp(end,first,lines.length-1);
    let a=first,b=end;
    if(around){
      if(a>0&&lines[a].from-lines[a-1].to<=2.4&&lines[b].to-lines[a-1].from<=11)a--;
      if(b+1<lines.length&&lines[b+1].from-lines[b].to<=2.4&&lines[b+1].to-lines[a].from<=13)b++;
      if(b+1<lines.length&&lines[b+1].from-lines[b].to<=1.2&&lines[b+1].to-lines[a].from<=16)b++;
    }
    const from=Math.max(0,lines[a].from-.21);
    const to=Math.min(duration,lines[b].to+.25);
    return {from:round(from),to:round(to),a,b,first,end};
  }
  function locate(point,prev,next,lines,duration) {
    const cross=typeof prev==='object'&&prev&&next&&prev.end<next.first;
    const between=cross&&lines[next.first].to-lines[prev.end].from<=16;
    const result={...point,where:'match',clip:excerpt(lines,duration,point.first,point.end,true)};
    const weak=point.status==='missing'||point.status==='search';
    const outside=cross && (point.end<=prev.end || point.first>=next.first);
    if(weak&&between&&(!point.matched||outside)){
      result.where='between';
      result.clip=excerpt(lines,duration,prev.end,next.first);
      result.left=prev.end;result.right=next.first;
    }else if(weak&&!point.matched){
      if(prev&&(!next||cross)){
        result.where='after';
        result.clip=excerpt(lines,duration,prev.end,prev.end,true);
      }else if(next){
        result.where='before';
        result.clip=excerpt(lines,duration,next.first,next.first,true);
      }else if(point.best.lex>0){
        result.where='guess';
      }else{
        result.where='start';
        result.clip=excerpt(lines,duration,0,0,true);
      }
    }else if(point.linked&&between&&point.first>prev.end&&point.end<next.first){
      const full=excerpt(lines,duration,prev.end,next.first);
      result.clip={...full,first:point.first,end:point.end};
    }
    return result;
  }
  // 同一数字的异写、同一单位的其他数值只作核对线索，不改变推荐顺序。
  function otherNumber(point,lines) {
    const suffix=new RegExp('^(?:则|則|折|册|个字|篇|天|'+baseUnits+'|日)','i');
    let candidate=null;
    for(const needle of point.missing){
      for(const option of needle.options){
        const parsed=option.match(/^(-?\d+(?:\.\d+)?)([a-z%\u3400-\u9fff]+)$/i);
        if(!parsed||!suffix.test(parsed[2]))continue;
        const [,digits,unit]=parsed;
        for(let i=0;i<lines.length;i++){
          const s=canonical(lineText(lines[i]));
          for(const num of s.matchAll(arabic)){
            const postfix=s.slice(num.index+num[0].length);
            const actual=postfix.match(suffix)?.[0]||'';
            if(!actual||actual!==unit&&num[0]!==digits)continue;
            // 已经对上的起点不能再拿来充当终点的疑似错字。
            if(point.found.some(t=>t.indices.length&&t.options.some(v=>v===num[0]+actual)))continue;
            const weight=Number(num[0]===digits)*3+Number(i>=point.clip.a&&i<=point.clip.b)*2;
            if(!candidate||candidate.weight<weight)candidate={i,weight,word:num[0]+actual,same:num[0]===digits,needle:needle.name};
          }
        }
      }
    }
    return candidate;
  }
  const priorities={warning:85,apart:71,long:60,missing:74,search:62,near:35,linked:20};
  function analyze(goals,take) {
    const {lines,duration}=take;
    if(!lines?.length||!goals.length)throw Error('还没有字幕或要点。');
    const points=goals.map(g=>analyzePoint(g,lines));
    const firm=p=>p.linked||p.status==='near'&&p.best.lex>.48;
    const all=points.map((p,j)=>{
      const prev=points.slice(0,j).reverse().find(firm)||null;
      const next=points.slice(j+1).find(firm)||null;
      const result=locate(p,prev,next,lines,duration);
      const extra=(result.where==='between'?9:0)+(p.missing.some(t=>t.numeric)?4:0);
      result.weight=priorities[p.status]+extra;
      result.counter=otherNumber(result,lines);
      result.alternatives=[];
      const add=(i,kind,term='')=>{
        if(i===undefined||i<0||i>=result.clip.a&&i<=result.clip.b||result.alternatives.some(a=>a.i===i))return;
        result.alternatives.push({i,kind,term});
      };
      if(result.counter)add(result.counter.i,'counter',result.counter.word);
      for(const t of p.found)if(!t.indices.some(i=>i>=result.clip.a&&i<=result.clip.b))add(t.indices[0],'term',t.name);
      for(const r of p.order) {
        if(result.alternatives.length>=3)break;
        if(r.lex>=.14)add(r.i,'similar');
      }
      if(p.best.lex>0&&result.alternatives.length<3)add(p.best.i,'weak');
      return result;
    });
    const focus=all.reduce((best,p,i)=>p.weight>all[best].weight?i:best,0);
    return {all,focus};
  }
  function delta(a,b){
    const got=b.found.filter((t,i)=>t.indices.length&&!a.found[i]?.indices.length);
    const lost=a.found.filter((t,i)=>t.indices.length&&!b.found[i]?.indices.length);
    return {got:got.map(t=>t.name),lost:lost.map(t=>t.name)};
  }
  return {canonical,occurrence,numbers,prepare,lexical,ranked,lineText,analyzePoint,analyze,delta,excerpt};
});
