/* Align a bounded comparison claim to the two author-selected series. Never treat the text model as an entailment judge. */
(function(G){
'use strict';
const node=typeof module==='object'&&module.exports;
const A=node?require('./logic.js'):G.ChartCheck;
const S=node?require('./scope.js'):G.Scope;
const dict={all:'每一项',mean:'算术平均',most:'超过半数',any:'至少一项',count:'明确次数',equal:'均值相等','?':'待确认'};
function relation(dir,strict=true){return dir>0?(strict?'高于':'不低于'):(strict?'低于':'不高于');}
function sentence(data,scope,dir=1,strict=true,swapped=false){
 const [a,b]=swapped?[data.b,data.a]:[data.a,data.b];
 return a+' '+({all:'在每一项都',mean:'的平均值',most:'在超过半数的条件下',any:'至少有一项'}[scope])+relation(dir,strict)+' '+b+'。';
}
function tidy(s){return String(s).normalize('NFKC').toLowerCase().trim()}
function split(raw){
 let out=[],begin=0;
 for(let i=0;i<raw.length;i++){
  if(/[，,。；;\n！？!?]/.test(raw[i])&&!(raw[i]===','&&/\d/.test(raw[i-1]||'')&&/\d/.test(raw[i+1]||''))||
     raw[i]==='.'&&!/\d/.test(raw[i+1]||'')&&(!raw[i+1]||/\s/.test(raw[i+1]))){
    const s=raw.slice(begin,i);
    if(s.trim())out.push({s,end:raw[i]});else if(out.length)out.at(-1).end+=s+raw[i];begin=i+1;
  }
 }
 if(begin<raw.length)out.push({s:raw.slice(begin),end:''});
 return out;
}
function maskNames(s,a,b){
 let v=tidy(s);
 for(const [name,tag] of [[a,'ⓐ'],[b,'ⓑ']].sort((x,y)=>y[0].length-x[0].length)){
   const q=tidy(name).replace(/[.*+?^∴$(){}|[\]\\]/g,'\\$&');
   const re=new RegExp((/^[a-z0-9]/.test(q)?'(?<![a-z0-9])':'')+q+(/[a-z0-9]$/.test(q)?'(?![a-z0-9])':''),'gu');
   v=v.replace(re,tag);
 }
 return v;
}
// Only auto-authorize short, explicit comparisons. Residual nouns may restrict a subset,
// name a third baseline or state an unsupported effect. The author can restate these.
function bounded(s){
 const parts=s.replace(/ⓐ|ⓑ|[\d\s><=≤≥]/g,' ').replace(/(?:准确率|召回率|正确率|延迟|速度|精度|得分|耗时|用时|成本|成绩|内存|分数|时延|误差|指标|表现|数值|结果|水平|数据集|条件|项目|测试|试验|实验|样本|设置|场景|工况|任务|划分|记录|方法|对照|方案|以上|比较|算术平均值|平均值|均值|平均|不低于|不小于|不高于|不大于|不逊于|不差于|高于|低于|小于|大于|多于|少于|等于|相同|领先|胜出|落后|超过半数|超过一半|超半|过半|大部分|大半|多数|所有|全程|全部|每一|无一例外|始终|总是|历次|至少|某些|各个|各项|每|比|更[低高多少好快差大小强]|较[低高]|优于|胜过|好于|战胜|差于|占优|超过|轮|组|项|次|个|种|一|各|中|有|均|都|在|上|下|的|也|与|和|但|而|且|并|其|赢|时)/g,'');
 const other=parts.replace(/\b(?:is|was|are|were|have|has|no|not|a|an|than|the|and|but|as|above|out|of|in|on|at|for|across|every|each|always|both|all|consistently|runs?|conditions?|scenarios?|benchmarks?|datasets?|settings?|trials?|tests?|tasks?|metrics?|scores?|values?|cases?|models?|methods?|folds?|accuracy|results?|latency|precision|recall|averages?|mean|means|averaged|equal|higher|better|lower|greater|smaller|larger|less|faster|worse|most|majority|more|half|some|outperforms?|beats?|surpasses?|wins?|exceeds?|also|its)\b/g,'');
 return !other.trim();
}
function infer(data,input,model,prior){
 // Normalize the common terminal form "A 比 B 高". A trailing value or subset still needs review.
 const s=maskNames(input,data.a,data.b).replace(/比\s*([ⓐⓑ])\s*([高低])$/u,'比$1更$2');
 const ai=S.classify(s,model);
 const signA=s.indexOf('ⓐ'),signB=s.indexOf('ⓑ');
 let reversed=signA>=0&&signB>=0?signA>signB:prior?.reversed||false;
 const counts=s.match(/(\d+)\s*(次|项|组|个)(?:划分|条件|任务|设置)?中(?:有)?\s*(\d+)\s*(?:次|项|组|个)/);
 const english=s.match(/\b(?:in |on )?(\d+) (?:of|out of) (\d+)\b/);
 const mean=/平均|均值|\b(?:averages?|averaged|mean)\b/.test(s);
 const every=/均(?=[不高低胜超])|每[一项种轮个次组]|全[部程胜]|所有|总是|历次|始终|各项|无一例外|各个|次次|轮轮|都(?:高|低|比|更|赢|少|超|多|优|领|不)|\b(?:always|all|every|each|consistently|both)\b/.test(s);
 let mode=counts||english?'count':/至少(?:有)?一[项个次组]|某些|\bsome (?:cases|conditions|tasks|datasets)\b/.test(s)?'any':
 /多数|大部分|(?:过|超)半|超过(?:一半|半数)|大半|\b(?:majority|most (?:of |cases|trials|settings|datasets|tasks|benchmarks|metrics|runs|conditions|models|methods|languages)|(?:more than|over) half)\b/.test(s)?'most':
 mean?'mean':every?'all':'?';
 const answer={mode,reversed,ai,dir:0,strict:true,count:counts?+counts[3]:english?+english[1]:null,total:counts?+counts[1]:english?+english[2]:null};
 const manual=why=>({...answer,why});
 if(!s)return manual('先写一句要核对的话。');
 const explicit=signA>=0&&signB>=0;
 const elide=prior?.bound&&((signA<0&&signB<0)||((prior.reversed?signA:signB)>=0&&(prior.reversed?signB:signA)<0&&s.startsWith('但平均值')));
 if(!explicit&&!(elide&&/^(?:且|并且|而且|其中|其|但|也|平均|算术平均|均值|在|每|并|多数|而|部分|特别|也|and |but |on average|with )/i.test(s))){
   return manual('需要明确比较对象。请用图例中的两个名字，或选择下方的写法。');
 }
 if((s.match(/ⓐ/g)||[]).length>1||(s.match(/ⓑ/g)||[]).length>1)return manual('这半句有多组比较，请分开核对。');
 answer.bound=true;
 if(/显著|明显|大幅|远高|远低|大大|显然|统计|置信|方差|倾向|稳定|显性|绝对|可能|未必|似乎|差不多|相近|接近|大致|约为|将近|至少比|中位|最好|最高|最低|最好|最差|整体|总和|因[为果]|从而|导致|更强大|\b(?:noticeably|significant(?:ly)?|clearly|strongly|slightly|near(?:ly)?|approximately|substantial(?:ly)?|usually|generally|best|worst|highest|lowest|median|variance|significance|probably|may|can|causes?|overall)\b/.test(s))return manual('程度、显著性或更大的比较范围需要额外依据。这里只能核对数值方向。');
 if(/(?:加权|增长|提升|不等于|依然不|低于和|仅在|(?:在|仅限|除|且)[A-Za-z0-9一二三四五六七八九十]+(?:下|时|内)|从.*到|仅考虑|以外|以[上下]|每隔|传输|均方|却|从来没|至少超过|不止|未超过|未高于|未低于|未领先|未落后|相较|相比|降低了|提高了|少了|倍|排名|百分点|变化率|误差条|优势收窄|趋势|连续上升|上升|下降|收敛|降幅|率先|差值|绝大多数|几乎|除了|除外|反而不|只有|前半|后半|区间内|分段|任意两个|至少两|仅|不论|即使|except|increase[ds]? by|\bbetween\b|\bafter\b|\bbefore\b|over time|without|compared with the previous)/i.test(s))return manual('这半句还带有条件、幅度或趋势。先选定要比较的两列和行范围。');
 if((s.match(/(?:高于|低于|超过(?!半数|一半)|优于|胜过|好于|更高|更低|更好|领先|[<>]|outperforms?|higher|lower|better|worse)/gi)||[]).length>1)return manual('发现多项关系。用逗号分开后逐项核对。');
 if(/平均(?:误差|绝对)|(?:每次|各次|每组|各组|每个|所有|全程|每项|各项|始终|都)[^，；]{0,9}(?:平均|均值)|(?:平均|均值).*都|\b(?:each|all|every|both).*\b(?:mean|average)|\b(?:average|mean).*\b(?:in each|in all|for each|for all)/i.test(s))return manual('表里可能已经是均值。请区分逐项比较和再求一次平均。');
 const rw=s.replace(counts?.[0]||english?.[0]||'xxx___','').replace(/过半数|超过一半|一半|至少(?:有)?一[项个次组]|每一[个种项次组轮]|每一轮/g,'');
 if(/[0-9０-９%％]|(?:第[一二三四五六七八九十]|[二三四五六七八九十]个)/.test(rw))return manual('这半句包含额外数值或限定条件。请不要把其中的阈值或范围当作全表。');
 const partial=s.replace(/不低于|不高于|不小于|不大于|不逊于|不差于|not lower than|not higher than|no lower than|no higher than/g,'');
 if(/(?:不|没|并非|非但|无关|未[能必]|没有|从未|无一(?!例外)|\b(?:not|never|no|less often)\b)/.test(partial))return manual('否定和例外需要再确认，请改成直接的高低比较。');
 if(/(?:不低于|不小于|[≥]|>=|not lower than|no lower than)/.test(s)){answer.dir=1;answer.strict=false;}
 else if(/(?:不高于|不大于|[≤]|<=|not higher than|no higher than)/.test(s)){answer.dir=-1;answer.strict=false;}
 else if(/低于|小于|更低|较低|更少|少于|更小|[<]|\b(?:lower|smaller|less)\b/.test(s))answer.dir=-1;
 else if(/高于|大于|超过(?!一半|半数)|更高|较高|更大|更多|多于|[>]|\b(?:higher|greater|larger|above|exceeds?|more than ⓑ)/.test(s))answer.dir=1;
 else if(/更好|领先|赢|好于|战胜|胜过|优于|占优|更快|胜出|不逊于|不差于|更差|落后|差于|更强|\b(?:better|best|worse|outperforms?|faster|beats?|wins?|surpasses?)\b/.test(s)){
    if(!data.better)return manual('“更好”取决于指标方向。先明确是越大越好，还是越小越好。');
    answer.dir=data.better*(/更差|落后|(?<!不)差于|\bworse\b/.test(s)?-1:1);answer.strict=!/不差于|不逊于/.test(s);
 }
 if(!bounded(s))return manual('句中还有范围、对象或限定词。请确认选中的两列覆盖这句话，再改写成单一比较。');
 if(/(?:均值|平均值)相同|equal means/.test(s)&&explicit&&!data.mixed){answer.mode='equal';answer.dir=1;return answer;}
 if(!answer.dir)return manual('没有读到明确的大小关系，请选一个要核对的说法。');
 if(mode==='?')return manual('这里没有说明“每次”“多数”还是“平均”。按你的本意选一种。');
 if(mode==='mean'&&data.mixed)return manual('指标单位不同，不能直接把这几行求平均。');
 if(mode==='count'&&(answer.total<1||answer.count>answer.total))return manual('结论里的总数和次数不相容。');
 return answer;
}
function repair(data,z,q){
 const a=q.reversed?data.b:data.a,b=q.reversed?data.a:data.b;
 const high=q.dir===1,rel=relation(q.dir,q.strict),unit=/每次|[0-9]\s*次/.test(q.s)?'次':data.unit||'项';
 if(q.mode==='mean'||q.mode==='equal'){
    if(q.scan.meanSign===0)return z.en?a+' and '+b+' have equal means':a+' 与 '+b+' 的平均值相同';
    const d=q.mode==='equal'?q.scan.meanSign:-q.dir;
    if(z.en)return a+' is '+(d<0?'lower':'higher')+' than '+b+' on average';
    const before=z.checks.at(-1);
    return before?.bound&&before.reversed===q.reversed&&!/[。？！.]/.test(before.end)?'但平均值'+relation(d,true)+' '+b:a+' 的平均值'+relation(d,true)+' '+b;
 }
 if(z.en)return a+' is '+(high?q.strict?'higher':'no lower':q.strict?'lower':'no higher')+' than '+b+' in '+q.scan.wins+' of '+q.scan.size+' cases';
 const metric=/(?:准确率|召回率|正确率|延迟|速度|精度|得分|耗时|用时|成本|成绩|内存|分数|时延|误差)/.exec(q.s)?.[0];
 const qualifier=unit==='次'&&data.scopeNoun?'次'+data.scopeNoun:unit;
 return a+(metric?' 的'+metric:' ')+'在 '+q.scan.size+' '+qualifier+'中有 '+q.scan.wins+' '+unit+rel+' '+b;
}
function review(data,raw,model){
 const chunks=split(raw);
 if(!chunks.length)throw Error('请输入待检查的句子。');
 if(chunks.length>10)throw Error('一次可检查 10 个分句，请先选出图旁最相关的句子。');
 const cache=new Map();
 function scan(dir,strict=true){
   const k=dir+'/'+strict;
   if(!cache.has(k))cache.set(k,A.calculate(data.rows,dir,strict,data.places??2));
   return cache.get(k);
 }
 const z={raw,en:!(/[\u3400-\u9fff]/.test(raw)),checks:[],basic:scan(1)};
 let prior=null;
 for(const piece of chunks){
   const q={...piece,...infer(data,piece.s,model,prior)};
   prior=['。','.','?','!','！','？'].includes(piece.end.trim())?null:q;
   if(!q.why){
    const u=q.scan=scan(q.dir*(q.reversed?-1:1),q.strict);
    if(u.unknown)q.why='有 '+u.unknown+' 处没有完整数值，不能直接替全表改稿。'+(u.first>=0?'已有一处可见的例外。':'');
    else if(q.mode==='equal')q.ok=u.meanSign===0;
    else if(q.mode==='count')q.ok=q.count===u.wins&&q.total===u.size;
    else q.ok=u[q.mode];
   }
   q.status=q.why?'ask':q.ok?'keep':'fix';
   if(q.status==='fix'){
     let newText=repair(data,z,q);
     if(q.mode==='mean'&&q.scan.meanSign===0)newText=z.en?(q.reversed?data.b:data.a)+' and '+(q.reversed?data.a:data.b)+' have equal means':(q.reversed?data.b:data.a)+' 与 '+(q.reversed?data.a:data.b)+' 的平均值相同';
     q.change=newText.replace(/(?<=[\u3400-\u9fff]) (?=[\u3400-\u9fff])/gu,'');
   }
   z.checks.push(q);
 }
 z.proposal=z.checks.map(c=>(c.change??c.s)+c.end).join('');
 z.fix=z.checks.filter(x=>x.status==='fix');z.ask=z.checks.filter(x=>x.status==='ask');z.keep=z.checks.filter(x=>x.status==='keep');
 return z;
}
const api={review,split,sentence,infer,dict,relation,maskNames};
if(node)module.exports=api;else G.Words=api;
})(globalThis);
