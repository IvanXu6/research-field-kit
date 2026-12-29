/* Plain, pasted and Excel-exported comparisons. Cells are kept as strings. */
(function(G){
'use strict';
const A=typeof module==='object'&&module.exports?require('./logic.js'):G.ChartCheck;
function split(text){
 if(typeof text!=='string'||text.length>5*1024*1024)throw Error('文本太大。请截取要比较的表格，控制在 5 MB 内。');
 let s=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/^\s*\n+/,'');
 let delim='',h=s.split('\n')[0];
 if(/^sep=[,;\t]$/i.test(h)){delim=h[4];s=s.slice(h.length+1);}
 if(!delim)delim=h.includes('\t')?'\t':h.indexOf(';')>=0&&h.indexOf(',')<0?';':',';
 let q=false,r=[],t='',was=false;const out=[];
 function end(){r.push(t.trim());if(r.length>256)throw Error('请选不超过 256 列的数据。');t='';was=false;}
 for(let i=0;i<s.length;i++){
  const c=s[i];
  if(q){if(c==='"'){if(s[i+1]==='"'){i++;t+='"';}else{q=false;was=true;}}else t+=c;}
  else if(c===delim)end();
  else if(c==='\n'){end();if(r.some(Boolean))out.push(r);r=[];if(out.length>10001)throw Error('最多读 10,000 行数据。');}
  else if(c==='"'&&t.trim().length===0){t='';q=true;}
  else if(was&&c.trim())throw Error('引号后应当是分隔符。可从 Excel 直接复制单元格。');
  else t+=c;
 }
 if(q)throw Error('最后一格的引号没有合上。');
 end();if(r.some(Boolean))out.push(r);
 return out;
}
function label(v){return String(v??'').replace(/[\r\t\n\u0000-\u001f]/g,' ').trim()}
function build(block,name='本地数据'){
 const raw=block.filter(a=>a.some(c=>label(c)));
 if(raw.length<2)throw Error('请保留列标题和至少一行数据。');
 const head=raw[0].map(label),size=head.length;
 if(size<2)throw Error('请至少放两列数据。粘贴表格时，可用制表符或英文逗号分列。');
 if(size>256||raw.length>10001)throw Error('需选不超过 256 列和 10,000 行数据。');
 if(head.every(v=>!v||/^[+\-]?\d+(?:\.\d+)?%?$/.test(v)))throw Error('第一行应是列名。请在数据上方写明比较对象。');
 const skip=size===2?0:1;
 const names=head.slice(skip);
 if(names.some(x=>!x||x.length>96))throw Error('请在第一行写清两组数据的名称，每项不超过 96 字。');
 if(new Set(names.map(s=>s.toLowerCase())).size!==names.length)throw Error('有重名列。请改成两个能区分的名称。');
 const keys=[],series=names.map(n=>({name:n,values:[]}));
 raw.slice(1).forEach((r,i)=>{
   if(r.length!==size)throw Error('第 '+(i+2)+' 行有 '+r.length+' 列，标题有 '+size+' 列。缺测请留空格并保留分隔符。');
   const key=skip?label(r[0]):String(i+1);
   if(!key||key.length>128)throw Error('请检查第 '+(i+2)+' 行的条件名称。');
   keys.push(key);
   r.slice(skip).forEach((s,k)=>series[k].values.push(label(s)));
 });
 return {name,keys,series,keyName:skip?head[0]:'序号',claims:[],kind:'line',flags:[]};
}
function pair(chart,left=0,right=1){
 const a=chart.series[left],b=chart.series[right];
 if(left===right||!a||!b)throw Error('请选择两个不同的比较对象。');
 const seen=new Set();let repeated=false;
 const rows=chart.keys.map((s,i)=>{
  const key=label(s);
  if(seen.has(key))repeated=true;
  seen.add(key);
  return {key:key||String(i+1),a:label(a.values[i]),b:label(b.values[i])};
 });
 if(!rows.length||rows.length>10000)throw Error('可核对的条件数是 1 至 10,000。');
 if(!a.name||!b.name||a.name.toLowerCase()===b.name.toLowerCase())throw Error('图中系列重名或没有标题。请先修改名称。');
 const scan=A.calculate(rows);
 if(chart.narrow?.length&&a.recorded&&b.recorded){
   const other=A.calculate(rows.map((r,i)=>({key:r.key,a:a.recorded[i],b:b.recorded[i]})));
   if(other.meanSign!==scan.meanSign||other.items.some((v,i)=>v.sign!==scan.items[i].sign))throw Error('图与工作簿的末位差异改变了比较方向。请先核对原值。');
 }
 if(scan.size===scan.unknown)throw Error('两列没有可比较的数值。请换一对数据列。');
 if(repeated)throw Error('横轴条件有重名，请在条件中加序号或分组。');
 if(chart.conflicts?.some(t=>t.index===left||t.index===right||t.index===-1))throw Error('工作簿与图表不一致，请先确认原文件。');
 return {a:a.name,b:b.name,rows};
}
function fromText(s,n){return build(split(s),n);}
function escapeCSV(s){const t=String(s);return /[",\r\n]/.test(t)?'"'+t.replaceAll('"','""')+'"':t;}
function mixedMetrics(keys){
 return keys.filter(k=>/f1|acc(?:uracy)?|spearman|pearson|recall|precision|mse|召回|准确率|耗时|延迟|精度|能耗|内存|功耗|速度/i.test(k)).length>=2;
}
const api={split,build,pair,fromText,label,escapeCSV,mixedMetrics};
if(typeof module==='object'&&module.exports)module.exports=api;else G.Tables=api;
})(globalThis);
