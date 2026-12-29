'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const put=(id,s)=>{$(id).textContent=s;};
  const html=(id,s)=>{$(id).innerHTML=s;};
  const samples={...globalThis.PROBE_SAMPLES};
  const title=t=>t.title||'导入的任务';
  let active='boxes',data,observed,report,probe,axis=0,predicted;
  const unit=()=>data.unit||'单位';
  const label=id=>{const x=data.probes.find(p=>p.id===id);return x.label||id;};
  const cost=x=>x+' '+unit();
  const format=arr=>arr.join('、');
  const col=(p,i)=>p.columns?.[i]||'读数 '+(i+1);
  const source=()=>data.cases.filter(s=>report.possible.includes(s.id));
  const common=ls=>ls.map(x=>'<div class="candidate"><b>'+esc(x.id)+'</b><span>'+esc(format(x.actions))+'</span></div>').join('');
  const facts=()=>{
    html('all','<table><thead><tr><th>情况</th><th>可行处理</th>'+data.probes.map(p=>'<th>'+esc(label(p.id))+'<br>'+esc(cost(p.cost))+'</th>').join('')+'</tr></thead><tbody>'+
      data.cases.map(s=>'<tr><td>'+esc(s.id)+'</td><td>'+esc(format(s.actions))+'</td>'+data.probes.map(p=>'<td>'+s.readings[p.id].map(([l,h],i)=>esc(col(p,i))+'　'+(l===h?l:l+' 至 '+h)).join('<br>')+'</td>').join('')+'</tr>').join('')+'</tbody></table>');
  };
  function load(key){
    const task=samples[key];
    const initial=ProbeChoice.analyse(task);
    data=task;active=key;observed={};report=initial;
    document.title=title(task)+' · 再测一次';
    html('example',Object.keys(samples).map(k=>'<option value="'+k+'">'+esc(title(samples[k]))+'</option>').join(''));
    $('example').value=key;
    put('demo',key==='mine'?'本地导入':'模拟样例');put('question',data.question||'先测哪一项，才能决定怎么做？');
    facts();render();
  }
  function go(){
    if($('planner').hidden)$('answer').scrollIntoView({block:'center'});
    else $('planner').scrollIntoView({block:'nearest'});
  }
  function render(){
    const {used,possible,choice,status,spent,actions}=report;
    put('status',used.length?'已用 '+cost(spent)+'，还剩 '+possible.length+' 种情况':'开始前有 '+possible.length+' 种情况');
    html('history',used.length?'<span>'+used.map(id=>esc(label(id))+'　<b>'+observed[id].join(' / ')+'</b>').join('　 ·　')+'</span><button id="back">撤回上一步</button>':'');
    if(used.length)$('back').onclick=()=>{
      delete observed[used.at(-1)];report=ProbeChoice.analyse(data,observed);render();
    };
    html('cost',choice?'<div>最多还需</div><div><strong>'+choice.cost+'</strong>'+esc(unit())+'</div>':'');
    const plan=report.single.length>0;
    $('planner').hidden=!plan;$('review').hidden=!plan;$('result').hidden=plan;
    if(status==='outside'){
      put('answer','这组读数超出了已知范围');
      put('why','先检查单位、抄录和校准。也可能有新情况，不能直接套用最接近的一项。');
    }else if(actions.length){
      put('answer',format(actions));
      put('why',actions.length>1?'这些处理对每一种剩余情况都可行，任选其一。':possible.length===1?'现有信息足够决定下一步。':'留下的情况都允许这样做，可以停在这里。');
    }else if(choice){
      put('answer',(used.length?'再':'先')+label(choice.first));
      const easiest=report.single.find(r=>r.works);
      const desc=choice.steps===1?'只需这一步就能确定可行处理。':'看完读数，再决定第二步测什么。';
      put('why',desc+(easiest&&easiest.cost>choice.cost?'若要求一次测完，'+label(easiest.id)+'要用 '+cost(easiest.cost)+'。':''));
    }else{
      put('answer',plan?'这些测法还不能保证选对':'还不能决定');
      put('why',plan?'有些读数同时符合几种需要不同处理的情况。试一下下面的例子。':'换一项能区分这些情况的新证据，或交由了解情况的人核对。');
    }
    if(!plan){
      put('outcome',status==='outside'?'没有相符的情况':'与读数相符的情况');html('conclusionList',common(source()));return;
    }
    put('step','第 '+(used.length+1)+' 步 / 最多 2 步');
    html('options',report.single.map(x=>'<button data-probe="'+x.id+'">'+esc(label(x.id))+'</button>').join(''));
    $('options').querySelectorAll('button').forEach(b=>b.onclick=()=>select(b.dataset.probe));
    select(choice?.first||report.single[0].id);renderTable();
  }
  function renderTable(){
    const fixed=report.fixed.filter(x=>x.works).sort((a,b)=>a.cost-b.cost)[0];
    const solo=report.single.find(x=>x.works);
    const minFixed=Math.min(fixed?.cost??Infinity,solo?.cost??Infinity);
    const amount=report.choice?.cost;
    put('payoff',!report.used.length&&Number.isFinite(minFixed)&&amount<minFixed?
      '如果出门前就得定好所有步骤，最少需要 '+cost(minFixed)+'。允许看到读数再选，最慢也只要 '+cost(amount)+'。':
      '每行都从当前信息重新出发。上限把第一次和必要的下一次加在一起。');
    const head='<div class="rank top"><span>先做什么</span><span>单次代价</span><span>所需代价上限</span><span>为什么</span></div>';
    html('table',head+report.single.map(r=>{
      const q=report.adaptive.find(k=>k.first===r.id);
      const next=Array.from(new Set((q?.rules||[]).map(k=>k.next).filter(Boolean)));
      const sequence=r.works?'单测就够。':q?.works?'需要时，再选「'+next.map(label).join('」或「')+'」。':(q?.example||r.example).cases.join('、')+'可能仍分不清。';
      const cap=r.works?cost(r.cost):q?.works?cost(q.cost):'不能保证';
      return '<div class="rank"><button data-inspect="'+r.id+'">'+esc(label(r.id))+' ↑</button><span><small>单次代价</small>'+esc(cost(r.cost))+'</span><span><small>代价上限</small>'+esc(cap)+'</span><span>'+esc(sequence)+'</span></div>';
    }).join(''));
    $('table').querySelectorAll('button').forEach(b=>b.onclick=()=>{select(b.dataset.inspect);go();});
  }
  function select(id){
    axis=0;probe=data.probes.find(p=>p.id===id);
    $('options').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.probe===id)));
    const single=report.single.find(r=>r.id===id);
    const clash=report.adaptive.find(r=>r.first===id)?.example||single.example;
    const mid=source()[0].readings[id].map(([l,h])=>Math.floor((l+h)/2));
    html('fields',mid.map((n,k)=>'<label>'+esc(col(probe,k))+'<input type="number" step="1" min="-1000000000" max="1000000000" required data-axis="'+k+'" value="'+n+'"></label>').join(''));
    $('fields').querySelectorAll('input').forEach(e=>{
      e.onfocus=()=>{axis=+e.dataset.axis;refresh();};
      e.oninput=()=>{axis=+e.dataset.axis;refresh();};
    });
    const setValues=values=>{$('fields').querySelectorAll('input').forEach((el,i)=>el.value=values[i]);refresh();};
    put('try-hard',clash?'试一组有歧义的读数':'填入一组样例');
    $('try-hard').onclick=()=>setValues(clash?.values[id]||mid);
    if(active==='boxes'&&!report.used.length&&id==='size')setValues([60]);
    else if(!report.choice&&clash)setValues(clash.values[id]);
    else refresh();
  }
  const inputs=()=>Array.from($('fields').querySelectorAll('input'),el=>el.valueAsNumber);
  function refresh(keepSlider=false){
    put('error','');$('record').disabled=false;
    const id=probe.id,v=inputs(),list=source();
    const bounds=list.map(z=>z.readings[id][axis]),min=Math.min(...bounds.map(r=>r[0])),max=Math.max(...bounds.map(r=>r[1]));
    if(!keepSlider){
      html('slider',min===max?'<p>这一列只有一个值。</p>':'<input type="range" aria-label="试填'+esc(col(probe,axis))+'" min="'+min+'" max="'+max+'" step="1" value="'+(Number.isFinite(v[axis])?v[axis]:min)+'"><p>拖动查看'+esc(col(probe,axis))+'变化时，还剩哪些情况。'+(v.length>1?'点选上方输入框切换显示列。':'')+'</p>');
      const e=$('slider').querySelector('input');
      if(e)e.oninput=()=>{$('fields').querySelectorAll('input')[axis].value=e.value;refresh(true);};
    }
    try{
      predicted=ProbeChoice.analyse(data,{...observed,[id]:v});
    }catch(e){
      predicted=null;put('error',e.message);$('record').disabled=true;html('plot','');html('possible','');put('next','');put('remaining','');return;
    }
    const x=n=>min===max?50:(n-min)*100/(max-min);
    html('plot',list.map((z,j)=>{
      const [l,h]=bounds[j],keep=predicted.possible.includes(z.id),mark=v[axis]>=min&&v[axis]<=max?'<b style="left:'+x(v[axis])+'%"></b>':'';
      return '<div class="trace '+(keep?'hit':'miss')+'"><span>'+esc(z.id)+'</span><div class="line" aria-hidden="true"><span style="left:'+x(l)+'%;width:'+(x(h)-x(l))+'%"></span>'+mark+'</div><span>'+l+(h!==l?' – '+h:'')+'</span></div>';
    }).join(''));
    const {actions,choice,status,possible}=predicted;
    put('remaining',possible.length+' / '+list.length+' 种');
    html('possible',possible.length?common(list.filter(x=>possible.includes(x.id))):'<p>没有任何一种情况与这组读数相符。</p>');
    const msg=status==='outside'?['核对单位和范围','请检查记录，也可能遇到了表外情况。']:actions.length?
      [format(actions),actions.length===1?'对剩下的情况都可行，可以停。':'以上做法任选其一，可以停。']:
      choice?['下一步，'+label(choice.first),'还需要 '+cost(choice.cost)+'，就能确定可行处理。']:
      ['仍然分不清',possible.length>2?'这些情况没有共同可行的处理。':'在剩下的步骤里，不能保证选对。'];
    html('next','<b>'+esc(msg[0])+'</b><p>'+esc(msg[1])+'</p>');
  }
  $('record').onclick=()=>{
    if(!predicted)return;
    observed[probe.id]=inputs();report=predicted;render();
    $('answer').scrollIntoView({block:'center'});
  };
  $('example').onchange=e=>load(e.target.value);
  $('new').onclick=()=>{load(active);window.scrollTo({top:0})};
  function modal(title,body){put('modalTitle',title);html('dialogBody',body);$('modal').showModal();}
  $('close').onclick=()=>$('modal').close();
  $('showlogic').onclick=$('help').onclick=()=>modal('先想清楚要做的决定',
    '<p>一条读数可能对应好几种情况。只要它们都允许同一种处理，就能停。只有结果会改变决定时，才需要继续测。</p><p>选择巡展箱，先试 60 厘米，再试 95 厘米。小箱该称重，大箱该翻底座。再看三场报告，试填人数 10。每两场都能找到共用房间，三场一起却找不到。</p><p>图上的横线是每种情况允许的读数范围，竖线是当前试填值。边界相接也算重叠。多列同时检查。只有点「记下读数」才会计入步骤。已记录的读数可撤回。</p><p>按容许的最坏情况比较，包含最多两次不同的观测。只考虑表中列出的情况和误差范围。<a href="METHOD.md">查看计算说明</a></p>');
  $('import').onclick=()=>{
    modal('使用自己的任务','<p>选一份 UTF-8 JSON，最多 512 KiB。每种情况给出可行处理、各测法的读数上下界，后两项要用同一尺度的整数。支持最多 30 种情况和 10 种测法。</p><p>打开 <a href="examples/boxes.json" download>巡展箱模板</a> 或 <a href="examples/agent.json" download>报表导出模板</a>。导入成功后从第一步开始。</p><input id="file" aria-label="本地 JSON" type="file" accept=".json,application/json"><p id="importError" class="warn" role="alert"></p>');
    const f=$('file');
    f.onchange=async()=>{
      const file=f.files[0];if(!file)return;
      try{
        if(file.size>524288)throw Error('请选择不超过 512 KiB 的任务文件。');
        const next=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
        if(!$('modal').open||f!==$('file'))return;
        ProbeChoice.analyse(next);samples.mine=next;load('mine');$('modal').close();
      }catch(e){if($('importError'))put('importError',e.message);}
    };
  };
  function download(name,d){
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)+'\n'],{type:'application/json'}));
    a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),20000);
  }
  $('save').onclick=()=>download('probe-report.json',{task:data,observations:observed,report});
  $('source').onclick=()=>download('probe-task.json',data);
  load(active);
})();
