/* Domain-specific short-text router. It proposes one behavioral question.
   It never accepts a policy. Only an explicit action by the user can do that. */
(function(g,head){
'use strict';
const labels=head.labels;
const clean=s=>String(s).normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[_/–—-]+/g,' ').replace(/\s+/g,' ').trim();
function terms(s){
 const bag=new Map(),add=(key,num)=>bag.set(key,(bag.get(key)||0)+num);
 const compact=clean(s).replace(/[^\p{L}\p{N}]/gu,'');
 for(const n of [1,2,3])for(let i=0;i<=compact.length-n;i++)add(compact.slice(i,i+n),[0,.38,1,.86][n]);
 const ws=clean(s).match(/[a-z]{2,}/g)||[];
 for(let i=0;i<ws.length;i++){
   const norm=ws[i].replace(/(s|ing|ed)$/,'');add(':'+norm,1.35);
   if(i)add(':'+ws[i-1]+' '+ws[i],1.55);
 }
 return bag;
}
const protos=labels.flatMap(k=>head.examples[k].map(s=>({k,s,v:terms(s)})));
const df=new Map();
for(const {v} of protos)for(const key of v.keys())df.set(key,(df.get(key)||0)+1);
function weight(v){
 let n=0;
 for(const [key,t] of v){
   const a=(Math.log1p(t))*(1+Math.log((protos.length+1)/((df.get(key)||0)+1)));
   v.set(key,a);n+=a*a;
 }
 if(n)for(const [k,t] of v)v.set(k,t/Math.sqrt(n));
 return v;
}
for(const p of protos)weight(p.v);
function lexical(s){
 const v=weight(terms(s)),sim=Object.fromEntries(labels.map(k=>[k,[]]));
 for(const p of protos){
   let value=0;
   for(const [key,num] of p.v)value+=num*(v.get(key)||0);
   sim[p.k].push(value);
 }
 return labels.map(k=>{const r=sim[k].sort((a,b)=>b-a);return .60*r[0]+.25*r[1]+.15*r[2];});
}
function semantic(vector){
 if(!head.coef||!vector||vector.length!==512)throw Error('需要本机语义向量。');
 let norm=0;
 const v=head.mean.map((m,i)=>{const t=vector[i]-m;norm+=t*t;return t;});
 if(!(norm>0))throw Error('语义向量无效。');
 return head.coef.map(c=>c.reduce((s,w,i)=>s+w*v[i],0)/Math.sqrt(norm));
}
function hint(t){
 const sel=/勾|选中|选择|全选|已选|框选|选项|多选|已挑|挑了|打钩|选了|已勾|选本页|勾上|打上钩|\bselect(?:ed|ion|ing)?\b|check(?:ed|boxes?)?|ticked|picked/.test(t);
 const all=/全选|全部选|表头|选全|一键|批量|打满|(?:只|仅)(?:能|允许)?(?:选中|选择|选|勾选)(?:当前页|本页)|圈出来|一起勾|一次[性把]|勾满|全部.*打勾|select ?all|all (matching|rows|results|records|items|pages)|(?:master|header) checkbox|bulk select/.test(t);
 const filter=/筛|过滤|搜索|查找|查询条件|搜不|分类|隐藏|keyword|filter|search|\bhidden\b/.test(t);
 const pager=/翻页|换页|切页|切换.{0,5}页|下一页|上[一]?页|上一屏|往后翻|跳页|前后翻|分页|页码|第[二2]页|pages?|paginat/.test(t);
 const mark=/去掉.{0,6}勾|取消全选|清除选择|取消本页|移除.{0,4}勾|点掉|反选|点第二次|unselect|deselect|clear (the )?(row )?selection|uncheck|untick/.test(t);
 const about=/之前|保持|保留|消失|还[在算]|不见|清[空除]|丢[掉失]|重置|取消|retain|keep|lost|los[te]|persist|reset|remov|clear|previous|hidden|drop|deselect|disappear/.test(t);
 const negative=/输入框|富文本|全选(?:文字|文本|代码|单词)|所有同名|选词|字体|暗色|快捷键|字号|边框|颜色|图标|宽度|高亮|对齐|焦点|聚焦|全库|忽略筛选|(?:包括|包含|不管)[^，。]{0,10}(?:被筛|未匹配|不匹配)|select all (?:occurrences|text|matches in editor)|\b(?:font|colour|color|alignment|style|focus|word|words|textarea|shortcut|spacing|icon|combobox|width|height|tooltip)\b|dropdown|misalign|off center|unclickable|not clickable|file name|filename|date format|列名|文件名|日期格式|disable row selection/.test(t);
 if(negative)return {k:'out',specific:true,negative};
 if((/导出|另存|下载|export|csv|excel|spreadsheet/.test(t))&&(sel||all||filter))return {k:'export',specific:true};
 if(mark&&(all||/所有页|本页|当前页/.test(t))&&!/再|第二页.*之前|previous.*when selecting/.test(t))return {k:'uncheck',specific:true};
 if(/连续|累加|叠加|每次只保留|additive|accumulat|replac.*old|(?:again|twice|another page|second page|next page|other pages?).*(?:select all|previous)|(?:select all|select page).*(?:second page|next page|other pages?|previous|another page)|(?:再|第二页|第 2 页|前一页|之前).{0,12}(?:全选|选本页|勾本页|表头)|(?:全选|本页).{0,12}(?:上一页|之前|前页|此前)/.test(t)&&sel)return {k:'stack',specific:true};
 if(filter&&sel&&(!all||about||/筛选后只保留|filter change/.test(t))&&!/selected filter|filter selection/.test(t))return {k:'hidden',specific:about};
 if(/(?:全选|点击全选|select all).{0,20}(?:取消|uncheck|deselect)/.test(t)&&!filter)return {k:'uncheck',specific:true};
 if(all&&(sel||filter||/表头/.test(t)))return {k:'scope',specific:/全选|只(?:能|允许)?选中当前页|select ?all|header checkbox|all rows/.test(t)};
 if(pager&&sel)return {k:'turn',specific:about};
 return {k:'out',specific:false};
}
function resolve(k,t){
 if(k==='out')return null;
 // A question, bug report, contradiction or proposal of two options is not a settled policy.
 const query=/\?|还是|或者|是否|要不要|可否|吗[。! ]*$|怎么|如何|该不该|哪[些个]|or (?:all|only|keep|reset)|^(?:should|can) (?:we|it|the|this)|how (?:can|do|does|should)|what (?:if|happens)|\bwhy\b/.test(t);
 if(query||/不要自动|不应该|不用再|不想|无需(?:再)?保留|不必保留|不允许保留|不再需要保留|不(?:要|用|许)保留|不要只|不希望|不要跨所有|should not (?:keep|retain|persist|maintain|select)|(?:do not|don't) (?:keep|retain|select|maintain|persist)/.test(t))return null;
 const report=/实际|现在[只会]|结果却|意外|总[会得]|丢失|消失|不见|失效|错误|没有起|不生效|不起作用|不符合|(?:bug|broken|unexpected|incorrect|wrong|not work|doesn't|issue|fails?|regress|unable|missing|problem|cannot|not (?:persist|respected)|loses?|lost|resets?|instead of|ignores?)\b/.test(t);
 if(report&&!/应该|希望|需要|必须|只允许|请(?:让|保留)|\b(?:should|must|want|need)\b/.test(t))return null;
 let a=false,b=false;
 if(k==='scope'){
   a=/(?:只|仅|限制|限定|就)(?:能|要|允许|限于)?(?:勾选|选择|选中|选|全选|作用于|对|影响|勾上|处理|在)?(?:当前这一页|本页|当前页|这一页|当页|这页)|不(?:要|能)?跨页|(?:only|limit(?:ed)? to) (?:select(?:ing)? )?(?:(?:rows|records|items) (?:in|on) )?(?:the )?(?:current|this) page|(?:this|current) page only/.test(t);
   b=/所有(?:符合|匹配|搜索命中|筛选后)|(?:匹配|命中|筛选后|筛出来|符合筛选|符合条件)(?:的|结果)?(?:全|每一)|跨(?:所有)?页全选|所有页(?:都要|全部|一起|全选)|包括(?:未加载|其他页|下一页)|全部页面|所有页面|全选所有页|多页也要|全部筛选结果|all (?:the )?(?:matching|filtered) (?:results|records|rows|users|items)|across all pages|all (?:rows|records) (?:across|on) all pages/.test(t);
 }else if(k==='turn'||k==='hidden'){
   a=/(?:保留|记住|保持|不变|延续|沿用|仍然?选|仍要|还要算|继续算)|(?:别|不|不要|不能|不得|无需)(?:再|自动|随便)?(?:清|丢|删|去掉|重置|取消|移除)|\b(?:retain|keep|preserve|persist|maintain)\b|(?:do not|don't|should not|shouldn't) (?:remove|clear|reset|deselect|lose)/.test(t);
   b=/(?:只|仅)保留(?:筛选|筛出|匹配|显示|可见)|(?:清空|清除|清掉|丢弃|取消|去掉|移除|重置|不(?:再)?保留|不(?:再)?算|别通知)|\b(?:clear|remove|reset|discard|deselect|exclude)\b/.test(t);
   if(/只保留(?:筛选|筛出|匹配|显示|可见)|不(?:再)?保留/.test(t))a=false;
   if(/(?:别|不|不要|不能|不得|无需)(?:再|自动|随便)?(?:清|丢|删|去掉|重置|取消|移除)|(?:do not|don't|should not|shouldn't) (?:remove|clear|reset|deselect|lose)/.test(t))b=false;
 }else if(k==='stack'){
   a=/累加|叠加|合并|保留|加上|别丢|不(?:要|能)?(?:覆盖|丢|清|取消)|一起算|accumulat|additive|(?:preserve|keep|retain|without losing|should not deselect)/.test(t);
   b=/(?:只|仅)(?:保留|留|算|选择|勾选)|替换|覆盖|不保留|replace|only (?:the )?(?:latest|new|last|current) page/.test(t);
   if(/只保留|仅保留|不保留/.test(t))a=false;
   if(/不(?:要|能)?覆盖/.test(t))b=false;
 }else if(k==='uncheck'){
   a=/只(?:去掉|取消|清|影响)|仅(?:清|取消|本页)|别把|保留(?:上|其|别)|不影响|(?:only|just) (?:the )?(?:current|this) page|(?:this|current) page only|keep (?:the )?other/.test(t);
   b=/所有页|全部清|全部取消|清空所有|all pages|entire (?:table|dataset)/.test(t);
 }else if(k==='export'){
   a=/(?:仅|只|就)(?:想|要|能)?(?:导出|下载|存|保存|包含|下)?(?:我|已|打|所)?(?:选|勾|挑)(?!了部分|了几|了两|了一)|仅限所选|(?:only |just )(?:the )?(?:currently )?(?:selected|checked)|(?:selected|checked) (?:rows|records|items) only/.test(t);
   b=/(?:全部|所有)(?:符合|匹配|结果|筛选|过滤|查询|命中)|(?:匹配|筛选后|符合条件)(?:的)?全部|all (?:matching|filtered) (?:rows|records|items|results)/.test(t);
 }
 if(/(?:不|别|不要|不能)(?:只|仅)|不应当|shouldn't only|not only/.test(t))return null;
 if(a===b)return null;
 return a?'A':'B';
}
function classify(s,vector,mode='hybrid'){
 const t=clean(s);
 const rule=hint(t),lex=lexical(t),neural=vector?semantic(vector):null;
 if((mode==='neural'||mode==='hybrid')&&!neural)throw Error('本机模型未就绪。');
 const order=values=>values.map((v,i)=>({k:labels[i],v})).sort((a,b)=>b.v-a.v);
 const rounded=v=>Math.round(v*1000)/1000;
 let scores=mode==='lex'?lex:mode==='rule'?labels.map(k=>Number(rule.k===k)):mode==='neural'?neural:
   labels.map((k,i)=>neural[i]*.68+lex[i]*.32+(rule.k===k&&k!=='out'?(rule.specific?.27:.11):0));
 const ranked=order(scores),best=ranked[0],margin=best.v-ranked[1].v;
 let k=best.k;
 let why='rank';
 if(!t||rule.negative||t.length>300){k='out';why='domain';}
 else if(mode==='hybrid'&&rule.specific&&rule.k!==k){k=rule.k;why='explicitAction';}
 else if(mode!=='rule'&&(best.v<(mode==='lex'?.13:.19)||margin<(mode==='lex'?.014:.032))){k='out';why='uncertain';}
 const choice=resolve(k,t),label=k==='out'?k:k+':'+(choice||'?');
 return {k,choice,label,mode,why,rule:rule.k,lex:order(lex)[0].k,neural:neural&&order(neural)[0].k,
   top:ranked.slice(0,2).map(r=>[r.k,rounded(r.v)]),margin:rounded(margin)};
}
const api={classify,resolve,clean,hint,labels};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.Route=api;
})(globalThis,typeof module!=='undefined'&&module.exports?require('./head.js'):globalThis.LocalHead);