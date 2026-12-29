/* Revision after the English title test. The frozen classifiers in route.js are unchanged.
  Product guard rails: executable row-selection intent only, English literal first.
  All decisions remain proposals until the user selects a button. */
(function(g,R){
'use strict';
const hasHan=s=>/[\u3400-\u9fff]/.test(s);
function guard(s){
 if(!s)return '先写一句你想改的行为。';
 if(s.length>300)return '这段比较长。挑一个动作，缩到 300 字内再试。';
 if(/表头.*(?:样式|显示|半选|图标|颜色)|半选状态|半选中|全选状态|全选样式|勾选状态不正确|全选框.*(?:灰|亮|不变|更新|显示)|词条高亮|组件样式|列宽|表格卡顿|性能问题|单元格|树形|树表|级联|父子|子节点|父节点|全选文本|内容全选|全选文字|框选文字|选中文字|输入框|全选代码|勾选列|列设置|选择列|导出列|禁用项|禁用行|全选禁用|排序方式|设置默认|回显异常|回调不触发|select(?:ing)? all .*text|all (?:the )?text|\btext\b|ctrl\+f|\bvisual state\b|indeterminate|checkbox is being|infinite row model|initial state|disabled row|forc\w* checkbox|selected columns|select columns|cells? selection|formulas?|tree ?select|isrowselectable|group(?:by|ing)|option values|performance|transfer:|date filter|set filter|filter (?:form|checkbox|values)|all filter|deselect all.*(?:except|keep one)|\bcolour\b|header state/.test(s))return '这句话更像在改外观、控件或特殊行。这里比较的是普通列表中哪些记录会被选中。';
 if(/忽略筛选|包含.*(?:筛掉|不匹配)|全部数据包括|全库|页内反选|随机选|随机抽|保留一[个条]不取消|even filtered out|ignore (?:any |the )?filter|including non ?matching/.test(s))return '这里的全选最多覆盖当前筛选结果，你的要求涉及另外一种范围。';
 if(/密码|登录|验证码|退款金额|运费|排序算法|裁剪|图像识别|翻译成|公式|前端样式|定时任务|搜索引擎|添加搜索框|加(?:个|一个)?搜索框|全选.*(?:快捷键|按钮位置)/.test(s))return '这件事超出名单选择的范围。';
 return '';
}
function readBack(k,s,raw){
 if(k==='out')return null;
 if(/(?:还是|或者|可能|二选一|or all|should we|which |whether|如果.*会不会|是否|要不要|吗$|吗\?)/.test(s))return null;
 // Describe the actual requested operation, never promote a complaint into a commitment.
 if(/错误|为什么|异常|bug\b|报错|无效|出现|失效|不能正常|不正常|无法|不生效|不一致|expected|失去|漏选|会丢|未选全|not working|doesn't|does not|unable|disappear|lost|ignored/.test(s)&&!/希望|应当|应该|必须|需要|想要|should |must |need /.test(s))return null;
 const explicit={
  scope:[/仅本页|(?:全选|选中|勾选|选择)(?:仅|只)?(?:限于|限定在|限|只针对|仅针对)(?:本页|当前页)|只(?:勾|选|考虑|操作|针对)(?:选|中|到|上)?(?:本页|这一页|当前页|当页)|当前页内全选|只(?:能|允许)?全选(?:本页|当页|当前页)|本页(?:的)?全选|(?:visible rows (?:on|in) a page|only (?:select )?(?:the )?(?:active|current|this) page|(?:current|active|this) page only)/,
   /跨页(?:一起)?全选|全选(?:要|可以|应|支持)?跨页|所有页(?:的)?(?:记录|数据|行|都选)|全部页(?:的)?(?:记录|数据|行)|筛选后的(?:所有|全部)|全选所有筛选|all (?:rows |items |records )?(?:from |on |across )all pages|all (?:matching|filtered) (?:results|rows|items)/],
  export:[/导出(?:所有|当前|这些)?(?:已|所)?(?:勾选|选中)(?:的|项|行|数据|记录|人员|$)|(?:只|仅)(?:导出|下载)(?:勾|选)|(?:export|print)(?: only)? (?:the )?selected (?:rows|records|items)|\bonlyselected\b|based on checkbox selected/,
    /导出(?:所有|全部)(?:匹配|筛选|过滤|结果|命中)|export (?:all )?(?:matching|filtered) (?:rows|items|records)/],
  turn:[/跨页保留|翻页不清|换页不清|翻页记住|跨页记忆|保留(?:翻页|换页)|(?:keep|retain|preserve|persist) (?:the |row )?selection (?:on|after|when)/,/翻页(?:后|时)?清空|切页清零|换一页就清除|reset (?:row )?selection (?:on|after)/],
  stack:[/累计选|累加选|不同页.*叠加|再次全选.*(?:追加|一起保留)/,/仅保留新|用新.*替换|覆盖上次/],
  hidden:[/筛掉.*(?:还要|也要|依然|照常)|保留隐藏|依旧选中/,/仅保留可见|取消隐藏项|被筛掉.*不算|移除被过滤/],
  uncheck:[/仅取消当前页|取消.*不影响.*页|cancel only (?:the )?current page/,/跨页清空|所有页面.*清空|全清空/]
 }[k];
 const [a,b]=explicit.map(re=>re.test(s));
 if(a&&b||/不要(?:只|仅)|不(?:能|要|允许|可以|该|应|希望|想)(?:把)?(?:跨页|保留|勾上|导出|清空所有|选中)|(?:not|never) (?:only|select|include|export)/.test(s))return null;
 if(a||b){
  const choice=a?'A':'B';return raw&&choice!==raw?null:choice;
 }
 return raw;
}
function run(text,v,method='product'){
 const s=R.clean(text),zh=hasHan(s);
 const reason=guard(s);
 const out=note=>({k:'out',choice:null,label:'out',source:'manual',reason:note,zh});
 if(reason)return out(reason);
 const hint=R.hint(s);
 if(hint.negative)return out('暂时找不到适合这句话的名单操作。');
 const strongExport=/(?:导出|下载|export|csv|excel)/.test(s)&&/(?:选中|勾选|勾过|已选|选了|挑了|selected|checked|selection)/.test(s);
 const strongClear=/取消全选|取消(?:当前页|本页)的?选|(?:clear|uncheck|deselect) (?:all|current|the whole)/.test(s);
 const strongRepeated=/(?:再|连续|再次|第二次|原来勾|前一批|上一页已勾|previously selected|keep previous|accumulate|again).{0,16}(?:全选|勾满|表头|本页|选中|select)|(?:全选|select all).{0,24}(?:上一页|前面选|之前|保留|previous|again)/.test(s);
 const strongScope=/全选|表头都选|整页勾|select ?all|all (?:matching|selected|table) rows/.test(s);
 let model=method==='guard-rule'?'rule':method==='guard-lex'?'lex':zh&&v?'hybrid':'lex';
 let r=R.classify(s,v,model);
 let k=r.k,source=model;
 const certain=strongExport?'export':strongClear?'uncheck':strongRepeated?'stack':strongScope?'scope':null;
 if(certain){k=certain;source='action';}
 if(!zh&&!certain){
  if(/(?:pagination.*(?:row|selection)|(?:row|selection).*pagination)/.test(s)&&!/los[et]|keep|preserve|reset|clear|persist|chang(?:e|ing) page|when |after /.test(s)){k='scope';source='action';}
  else if(hint.specific){k=hint.k;source='rule';}
  else if(k==='out'||r.margin<.055) return out('英文描述还不够具体。可以用下方一个动作继续。');
 }
 if(zh&&!certain&&model==='lex'&&method==='product'){k=R.classify(s,null,'rule').k;source='rule';}
 if(k==='out')return out('暂时没认出要比较的动作。可以补一句，或者直接选个场景。');
 const choice=readBack(k,s,R.resolve(k,s));
 return {k,choice,label:k+':'+(choice||'?'),zh,source,reason:'',modelTopic:r.k,rule:hint.k,lex:r.lex,neural:r.neural};
}
const api={run,guard,hasHan};if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.Intent=api;
})(globalThis,typeof module!=='undefined'&&module.exports?require('./route.js'):globalThis.Route);