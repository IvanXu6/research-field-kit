/* Native charts, Excel tables and pasted data share the confirmation step. */
(function(G){
'use strict';
const {$,E,I,short,active,show,close,failure,model,live}=UI,W=Words;

const opts=(list,fn=v=>v)=>list.map((v,i)=>'<option value="'+i+'">'+E(fn(v,i))+'</option>').join('');
function trace(t){
 if(!t)return '';
 if(t.agreement)return '整幅图的 '+t.compared+' 个数值点已与内嵌表核对。';
 if(!t.compared)return '图表缓存未与工作簿核对。';
 return '整幅图已对照 '+t.compared+'/'+t.sourceCells+' 个图表数值点。';
}
function parts(d){
 const {a,b}=d;
 const low=Number($('better').value)<0;
 return {both:a+' 每一项都'+(low?'低于':'高于')+' '+b+'，平均值也更'+(low?'低':'高')+'。',
    ...Object.fromEntries(['mean','all','most'].map(k=>[k,W.sentence(d,k,low?-1:1)]))};
}
function mount(d,text,editIndex=-1,reuse=false){
 $('customClaim').innerHTML=$('claimForm').innerHTML;
 const draft=$('draft'),q=$('better'),mixed=$('mixed');
 draft.value=text;q.value=String(d.better||0);mixed.checked=!!d.mixed;$('metric').value=d.metric||'';
 const prior=active().source?.claim;
 const canReuse=!!(reuse&&prior);
 $('reuse').hidden=!canReuse;
 $('reuse').onclick=()=>{draft.value=prior;render()};
 const render=()=>{
   $('both').disabled=$('mean').disabled=mixed.checked;
   const raw=draft.value.trim(),zone=$('suggest');
   zone.innerHTML='';
   if(!raw){zone.textContent='写上“'+d.a+'”和“'+d.b+'”。点击上面的写法可先生成一句，再改成自己的措辞。';return;}
   let result;
   try{result=W.review({...d,better:+q.value,mixed:mixed.checked},raw,model)}catch(e){zone.textContent=e.message;return;}
   const pick=editIndex>=0?result.checks[editIndex]:null;
   const pending=pick?.why?pick:result.ask[0];
   if(!pending){
     zone.textContent='将核对 '+result.checks.length+' 处 · '+result.checks.map(v=>W.dict[v.mode]).join('、')+'。请确认两列的单位与条件一致。';return;
   }
   const hint=pending.ai.label;
   zone.innerHTML='<p>'+E(pending.why)+'</p>';
   if(pending.scan?.unknown)return;
   if(hint!=='?'&&!(hint==='mean'&&mixed.checked))zone.innerHTML+='<p>本机小模型建议先看“'+E(W.dict[hint])+'”。是否符合原意，由你确认。</p>';
   const i=result.checks.indexOf(pending),items=['all','most','mean','any'].filter(k=>!mixed.checked||k!=='mean');
   const scope=items.includes(pending.mode)?pending.mode:items.includes(hint)?hint:items[0];
   const dir=pending.dir||+q.value||1;
   const rel=[1,-1,2,-2],start=pending.strict?dir:dir*2;
   const swap=pending.reversed;
   zone.innerHTML+='<div class="row examples" style="margin:9px 0"><strong>'+E(swap?d.b:d.a)+'</strong><select id="scopeChoice" aria-label="比较范围" style="width:auto;padding:6px">'+items.map(k=>'<option value="'+k+'" '+(k===scope?'selected':'')+'>'+W.dict[k]+'</option>').join('')+'</select><select id="signChoice" aria-label="比较关系" style="width:auto;padding:6px">'+rel.map(j=>'<option value="'+j+'" '+(j===start?'selected':'')+'>'+W.relation(Math.sign(j),Math.abs(j)===1)+'</option>').join('')+'</select><strong>'+E(swap?d.a:d.b)+'</strong><button id="guideText" class="chip">改写第 '+(i+1)+' 句</button></div><p>改写只保留数值比较，会去掉额外限定。请先看一遍再核对。</p>';
   $('guideText').onclick=()=>{
    const r=+$('signChoice').value,s=W.sentence(d,$('scopeChoice').value,Math.sign(r),Math.abs(r)===1,swap);
    draft.value=result.checks.map((p,j)=>j===i?s.slice(0,-1)+(p.end||'。'):p.s+p.end).join('');
    render();draft.focus();
   };
 };
 for(const k of ['all','both','most','mean'])$(k).onclick=()=>{draft.value=parts(d)[k];render();draft.focus()};
 mixed.onchange=q.onchange=draft.oninput=render;
 render();
}
function readClaim(){
 const claim=$('draft').value.trim();
 if(!claim)throw Error('请写一句待核对的比较，或点一种现成的写法。');
 if(claim.length>700)throw Error('请选择与图最相关的句子，最多 700 字。');
 return {claim,better:+$('better').value,mixed:$('mixed').checked,metric:$('metric').value.trim()};
}
function edit(i=-1){
 const {m}=active(),d=m.data;
 show('编辑句子','<div class="stack"><div class="row examples"><span class="series left">'+E(d.a)+'</span><span>与</span><span class="series right">'+E(d.b)+'</span><span class="fill"></span><span class="note">'+d.rows.length+' 行</span></div><div id="customClaim"></div><div id="readErr" class="warnbox" role="alert" hidden></div></div>',
 '<button id="cancel" class="pale">取消</button><button id="confirm" class="solid" data-icon="check">重新核对</button>');
 mount(d,d.claim,i);$('cancel').onclick=close;
 $('confirm').onclick=()=>{try{UI.change(readClaim(),'已按原值核对')}catch(e){failure(e.message)}};
 if(i>=0&&m.z.checks[i]){
   const start=m.z.checks.slice(0,i).reduce((a,k)=>a+k.s.length+k.end.length,0);
   $('draft').setSelectionRange(start,start+m.z.checks[i].s.length);
 }
 $('draft').focus({preventScroll:true});
}
function findClaim(t,d){
 const s=t.normalize('NFKC').toLowerCase(),n=q=>q.normalize('NFKC').toLowerCase();
 if(!s.includes(n(d.a))||!s.includes(n(d.b)))return -1;
 const comparisons=/高|低|快|慢|多|少|占优|优于|赢|胜|好|强|差于|领先|落后|[<>≤≥]|higher|lower|better|faster|worse|outperform|beats?|wins?|surpass|equal|greater/i;
 if(!comparisons.test(s))return 0;
 return 5+(Scope.keyword(s)==='?'?0:2)+(t.length<=150?1:0);
}
function start(file=null,old=null,dropped=null){
 const tag=show('打开材料',$('importForm').innerHTML,
   '<span class="note" id="readCaption">只在本机读取，不会改动原文件。</span><span class="fill"></span><button class="solid" id="confirm" data-after="right">读入表格</button>');
 let deck,chart,pair,block=false;
 const submit=$('confirm'),load=$('file');
 function reset(){
   $('uploadWrap').hidden=false;$('binding').hidden=true;$('readCaption').textContent='只在本机读取，不会改动原文件。';
   block=false;submit.disabled=false;submit.innerHTML='读入表格'+I('right');failure('');
   load.value='';deck=null;pair=null;
 }
 function choose(table){
   deck=table;$('uploadWrap').hidden=true;$('binding').hidden=false;
   $('fileName').textContent=deck.filename;
   $('inputChart').innerHTML=opts(table.charts,q=>q.name+'（'+q.keys.length+' 行）');
   $('inputChart').value=String(old?.chartIndex??0);$('chartWrap').hidden=table.charts.length===1&&!(table.kind==='pptx'||table.kind==='xlsx');
   submit.innerHTML='开始核对'+I('right');$('readCaption').textContent='确认对象和行范围';
   $('inputChart').onchange=()=>chooseChart();
   chooseChart(old);
   $('dialogBody').scrollTop=0;
 }
 function chooseChart(init){
   chart=deck.charts[+$('inputChart').value];
   const options=opts(chart.series,q=>q.name);
   $('colA').innerHTML=$('colB').innerHTML=options;
   $('colA').value=String(init?.left??0);$('colB').value=String(init?.right??1);
   for(const k of ['colA','colB'])$(k).onchange=()=>{
    const other=$(k==='colA'?'colB':'colA');
    if($(k).value===other.value&&chart.series.length===2)other.value=String(1-Number($(k).value));
    rebind();
   };
   rebind(init);
 }
 function rebind(init=null){
   failure('');failure('','problem');
   const a=Number($('colA').value),b=Number($('colB').value);
   const warnings=[...(chart.flags||[]),...deck.issues.map(q=>'另有内容略过。'+q)];
   const facts=[chart.keys.length+' 行 · '+short(chart.keys[0],20)+' 到 '+short(chart.keys.at(-1),20)+'。',trace(chart.trace),...warnings].filter(Boolean);
   $('trace').textContent=facts.join(' ');
   $('slideWrap').hidden=true;$('customClaim').innerHTML='';
   submit.disabled=true;pair=null;
   try{
    const conflicts=(chart.conflicts||[]).filter(q=>[a,b,-1].includes(q.index));
    if(conflicts.length){
     const q=conflicts[0];
     throw Error('暂停核对。'+q.sheet+'!'+q.ref+' 不一致，图中是 '+q.cached+'，工作簿中是 '+q.inBook+'。所选系列共有 '+conflicts.length+' 处冲突。请回源表确认，也可以另选一幅图。');
    }
    const chosen=Tables.pair(chart,a,b);
    const keys=chart.keys;
    const mixed=Tables.mixedMetrics(keys);
    const vertical=/划分|重复|轮次|次数|runs?|folds?/i.test(chart.keyName||'');
    pair={...chosen,source:chart.name,filename:deck.filename,chartIndex:+$('inputChart').value,left:a,right:b,trace:chart.trace,flags:warnings,
        kind:chart.kind||'line',unit:vertical?'次':'项',scopeNoun:/划分|fold/i.test(chart.keyName||'')?'划分':'',
        mixed:init?.mixed??mixed,better:init?.better??0,metric:init?.metric||'',places:init?.places??2};
    const pool=chart.claims||[],ranked=pool.map((t,k)=>({k,score:findClaim(t,chosen)})).sort((a,b)=>b.score-a.score);
    const best=ranked[0]?.score>0?ranked[0].k:-1;
    const nearby=$('slideText');$('slideWrap').hidden=!pool.length;
    nearby.innerHTML='<option value="-1">自己写一句</option>'+opts(pool,t=>short(t,72));
    const suggestion=init?.claim??pool[best]??'';
    nearby.value=String(pool.indexOf(suggestion));
    const reuse=active().source?.a===pair.a&&active().source?.b===pair.b;
    nearby.onchange=()=>{mount(pair,pool[+nearby.value]||'',-1,reuse);$('draft').focus()};
    mount(pair,suggestion,-1,reuse);
    submit.disabled=false;
   }catch(e){failure(e.message,'problem');}
 }
 async function read(file){
   if(block||!file)return;block=true;submit.disabled=true;failure('');
   $('readCaption').textContent='正在本机解读文件…';
   try{
     const r=await OfficeInput.load(file);
     if(!live(tag))return;
     old=null;choose(r);
   }catch(e){
    if(live(tag)){reset();failure(e.message||'没有读到数据。请检查文件或粘贴表格。')}
   }finally{block=false;}
 }
 $('browse').onclick=()=>load.click();
 load.onchange=()=>read(load.files[0]);
 $('fill').onclick=()=>{$('paste').value='条件,新方案,旧方案\n清晨,94.2,92.3\n中午,95.5,93.2\n傍晚,90.1,91.5\n夜间,91.3,90.4';$('paste').focus()};
 $('replaceFile').onclick=()=>{old=null;reset()};
 submit.onclick=()=>{
  if(block)return;
  try{
    if(!deck){
      const c=Tables.fromText($('paste').value,'粘贴的表格');old=null;
      choose({kind:'text',filename:'本机粘贴',charts:[c],issues:[]});failure('');
      $('draft').focus();return;
    }
    if(!pair)return;
    UI.fileStart({...pair,...readClaim()},deck);
  }catch(e){failure(e.message)}
 };
 if(file)choose(file);
 if(dropped)read(dropped);
}
G.Importer={start,edit,trace,findClaim};
})(globalThis);
