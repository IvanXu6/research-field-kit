'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const {readTake, readGoals, validateGoals, compare, exportFiles, clock} = StageLite;
  const {canonical, occurrence, prepare} = StageCompare;
  const bytes = text => new TextEncoder().encode(text);
  const stamp = seconds => clock(seconds).slice(3);
  const msg = (id, text = '') => { $(id).textContent = text; $(id).hidden = !text; };
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function button(label, action, cls) {
    const b = el('button', label, cls);
    b.type = 'button';
    b.addEventListener('click', action);
    return b;
  }

  let session, current, draft, importId = 0;
  function openReport(goals, takes, only, example) {
    const report = compare(goals, takes, {only});
    session = {goals, takes, only, example, report};
    current = report.focus;
    $('desk').hidden = false;
    $('export').disabled = false;
    $('sample').hidden = example && !draft;
    msg('error');
    render();
  }
  async function example() {
    try {
      const data = globalThis.StageSample;
      const goals = readGoals(bytes(data['goals.json']));
      const takes = await Promise.all(['first.srt','redo.vtt'].map(n=>readTake(n,bytes(data[n]))));
      if ($('setup').open) return;
      draft = null;
      openReport(goals, takes, 2, true);
    } catch (error) {
      msg('error','示例未能载入。请先完整解压，用新版 Edge 或 Chrome 打开 index.html。'+error.message);
    }
  }
  function choose(id, scroll) {
    current = id;
    render();
    if (scroll) {
      $('question').focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  }
  // Keep original transcript characters. A normalized hit can emphasize the
  // whole line. Only visibly aligned spellings are marked inside a line.
  function matching(text, goal) {
    const s = canonical(text);
    return prepare(goal).terms.flatMap(t => t.options.filter(w=>occurrence(s,w)>=0));
  }
  function lineNode(line, goal, selected) {
    const hits = matching(line.text,goal);
    const row = el('div', undefined, 'line');
    const time = el('time', stamp(line.from));
    time.title = clock(line.from)+' – '+clock(line.to);
    const txt = el(selected || hits.length ? 'strong' : 'span');
    // Search literal forms only. Subtitle strings always go into text nodes.
    let rest = line.text;
    while (rest.length) {
      const chunks = hits.map(w=>({w,i:occurrence(rest.toLowerCase(),w)}))
        .filter(x=>x.i>=0).sort((a,b)=>a.i-b.i || b.w.length-a.w.length);
      if (!chunks.length) break;
      const {i,w} = chunks[0], end = i+w.length;
      txt.append(rest.slice(0,i), el('mark',rest.slice(i,end)));
      rest = rest.slice(end);
    }
    txt.append(rest);
    row.append(time,txt);
    return row;
  }
  function showTranscript(index, point, goal) {
    const take = session.takes[index];
    $('read-title').textContent = (index ? '第二遍' : '第一遍')+' · '+take.lines.length+' 句';
    const list = $('all-lines');
    list.replaceChildren();
    let anchor;
    for (const line of take.lines) {
      const inside = line.from >= point.clip.from && line.to <= point.clip.to;
      const row = lineNode(line,goal,inside);
      if (!anchor && inside) anchor = row;
      list.append(row);
    }
    $('reading').showModal();
    list.scrollTop = anchor ? Math.max(0,anchor.offsetTop-list.offsetTop-32) : 0;
  }
  function sheet(index, point, goal) {
    const card = el('article',undefined,index?'sheet second':'sheet');
    const head = el('div',undefined,'row');
    const name = el('h2',undefined,'name');
    name.append(el('span',index?'B':'A','letter'), index?'第二遍':'第一遍');
    head.append(name,el('span',point.hint,'meta'));
    const passages = el('div',undefined,'passages');
    for (const line of point.clip.lines) {
      passages.append(lineNode(line, goal, !point.hit.length && point.clip.lines.length===1));
    }
    card.append(head,passages);
    if (point.warning) {
      const prefix = {order:'请核对数字方向', plan:'说的是计划吗？', negative:'请检查否定语气'}[point.warning.type];
      card.append(el('p',prefix+'　'+point.warning.cue,'warning'));
    }
    if (point.missing.length) {
      let text = '没找到 '+point.missing.join('、');
      if (point.otherNumber) text += '。另有 '+point.otherNumber.word+'（'+stamp(point.otherNumber.from)+'）';
      card.append(el('p',text,'note'));
    } else if (point.status==='apart') {
      card.append(el('p','这些词分散在不同位置，打开全文检查是否有关。','note'));
    } else if (point.status==='search') {
      card.append(el('p','这里只是附近的字幕，可换一个原词再找。','note'));
    }
    const foot = el('div',undefined,'foot');
    foot.append(el('time',stamp(point.clip.from)+' – '+stamp(point.clip.to)),
      button('完整字幕 ↗',()=>showTranscript(index, point, goal),'subtle'));
    card.append(foot);
    return card;
  }

  function render() {
    const {report,only,example,takes} = session;
    const {items} = report;
    const row = items[current-1];
    $('source').textContent = example?'公交站示例':'我的字幕';
    $('scope').textContent = only ? '只重讲第 '+only+' 项' : takes.length===2 ? '整段重讲' : '仅第一遍';
    $('position').textContent = current+' / '+items.length;
    $('prev').disabled = current===1;
    $('next').disabled = current===items.length;
    $('question').textContent = row.goal.label;
    const delta = $('delta');
    delta.replaceChildren();
    if (!row.b) {
      delta.append(row.scope==='first-only'?'这一项没有重讲，只看第一遍。':'先看第一遍的原句，准备重讲时再加第二份字幕。');
    } else {
      for (const [terms, label, cls] of [[row.added,'第二遍多找到','tag'],[row.lost,'第二遍少找到','tag lost']]) {
        if (terms.length) delta.append(el('span',label),...terms.map(t=>el('span',t,cls)));
      }
      if (!delta.childElementCount) {
        if (!prepare(row.goal).terms.length) delta.append('按问题里的字词定位。补上想找的词，可以查看增减。');
        else if (!row.a.hit.length) delta.append('两遍都没找到指定词，看看是否换了说法。');
        else delta.append('两遍找到的词相同。看看主语、条件和数字顺序有没有变。');
      }
    }
    $('pair').replaceChildren(sheet(0,row.a,row.goal));
    if (row.b) $('pair').append(sheet(1,row.b,row.goal));
    $('nav').replaceChildren(...items.map(item=>{
      const nav = button('',()=>choose(item.id,true));
      nav.setAttribute('aria-current',String(item.id===current));
      const label = el('span',item.goal.label);
      let info = item.scope==='first-only' ? '只看第一遍' : item.b?.hint ?? item.a.hint;
      if (item.added.length || item.lost.length) {
        info = [item.added.length?'多找到 '+item.added.length+' 处':'',
                item.lost.length?'少找到 '+item.lost.length+' 处':''].filter(Boolean).join(' · ');
      }
      label.append(el('small',info));
      nav.append(el('span',String(item.id).padStart(2,'0'),'num'),label);
      return nav;
    }));
  }
  $('prev').onclick = ()=>choose(current-1,false);
  $('next').onclick = ()=>choose(current+1,false);
  $('sample').onclick = example;

  function readRows() {
    return Array.from($('editor').children).map(row=>{
      const [label,keys] = row.querySelectorAll('input');
      return {label:label.value.trim(),keys:keys.value.trim()};
    });
  }
  function updateScope(value = $('mode').value) {
    const show = Boolean(draft.inputs[1]);
    $('scope-box').hidden = !show;
    $('clearB').hidden = !show || draft.example;
    const mode = $('mode');
    mode.replaceChildren(new Option('整段都讲了',''));
    readRows().forEach((goal,i)=>{
      mode.add(new Option('只讲了第 '+(i+1)+' 项　'+goal.label.slice(0,24),String(i+1)));
    });
    mode.value = value ? String(value) : '';
    if (mode.selectedIndex<0) mode.value='';
  }
  function editRows(goals, selection) {
    $('editor').replaceChildren(...goals.map((g,i)=>{
      const row = el('div',undefined,'goal-row');
      const fields = el('div');
      const label = el('input'), keys = el('input');
      label.placeholder = '例如，测试时用了多少样本？';
      keys.placeholder = '关键词（选填） 如 30次、延迟';
      label.value = g.label; keys.value = g.keys;
      label.maxLength = 96; keys.maxLength = 110;
      label.setAttribute('aria-label','第 '+(i+1)+' 项问题');
      keys.setAttribute('aria-label','第 '+(i+1)+' 项关键词');
      label.oninput = ()=>updateScope();
      fields.append(label,keys);
      const remove = button('×',()=>{
        const currentRows = readRows();
        currentRows.splice(i,1);
        let n = Number($('mode').value);
        if (i+1===n) n=0;
        else if (i+1<n) n--;
        editRows(currentRows,n);
      },'remove');
      remove.disabled = goals.length===1;
      remove.setAttribute('aria-label','删除第 '+(i+1)+' 项');
      row.append(el('span',String(i+1).padStart(2,'0'),'num'),fields,remove);
      return row;
    }));
    $('add').disabled = goals.length>=8;
    updateScope(selection);
  }
  function setup(editing) {
    importId++;
    draft = {inputs: editing ? session.takes.slice() : [], example:editing && session.example};
    $('inputs').reset();
    $('setup-title').textContent = editing ? '编辑要点' : '用我的字幕';
    $('file-tip').hidden = draft.example;
    document.querySelector('.pickers').hidden = draft.example;
    $('run').disabled=false;
    for (const [i,key] of ['A','B'].entries()) {
      $('name'+key).textContent = draft.inputs[i] ? '沿用 '+draft.inputs[i].lines.length+' 句 · 点此替换' : '选择字幕';
    }
    msg('problem');
    editRows(editing ? session.goals : [{label:'',keys:''}],editing ? session.only : null);
    $('setup').showModal();
    $('setup').scrollTop=0;
  }
  $('upload').onclick = ()=>setup(false);
  $('edit').onclick = ()=>setup(true);
  $('setup').onclose = ()=>{ importId++; draft=null; $('inputs').reset(); $('editor').replaceChildren(); };
  for (const b of document.querySelectorAll('.close')) b.onclick=()=>b.closest('dialog').close();
  for (const [i,key] of ['A','B'].entries()) {
    $('take'+key).onchange = event=>{
      const file=event.target.files[0];
      if(!file)return;
      draft.inputs[i]=file;
      $('name'+key).textContent = file.name;
      msg('problem');
      updateScope();
    };
  }
  $('clearB').onclick = ()=>{
    draft.inputs.length = 1;
    $('takeB').value = '';
    $('nameB').textContent = '选择字幕';
    msg('problem');
    updateScope('');
  };
  $('add').onclick = ()=>{
    editRows([...readRows(), {label:'',keys:''}],$('mode').value);
    $('editor').lastElementChild.querySelector('input').focus();
  };
  $('goalFile').onchange=async event=>{
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    const id = ++importId;
    try {
      if (file.size>StageLite.GOAL_LIMIT) throw Error('要点文件超过 64 KiB。');
      const goals=readGoals(await file.arrayBuffer());
      if(id===importId) {editRows(goals,'');msg('problem');}
    } catch (err) { if(id===importId)msg('problem',err.message); }
  };
  $('inputs').onsubmit=async event=>{
    event.preventDefault();
    const id=++importId;
    $('run').disabled=true;
    msg('problem');
    try {
      if (!draft.inputs[0]) throw Error('先选择第一遍的 SRT 或 VTT 字幕。');
      const rows=readRows();
      const blank=rows.findIndex(g=>!g.label);
      if (blank>=0) {
        $('editor').children[blank].querySelector('input').focus();
        throw Error('先写下第 '+(blank+1)+' 项的问题，也可以删掉这个空行。');
      }
      const goals=validateGoals(rows);
      const only=Number($('mode').value)||null;
      const {inputs,example} = draft;
      const takes = await Promise.all(inputs.slice().map(async (source,i)=>{
        if (!(source instanceof File)) return source;
        try {
          if (source.size>StageLite.CAPTION_LIMIT) throw Error('字幕超过 2 MiB。');
          return await readTake(source.name,await source.arrayBuffer());
        } catch (e) { throw Error((i?'第二遍':'第一遍')+'字幕，'+e.message); }
      }));
      if (id!==importId) return;
      openReport(goals,takes,only,example);
      $('setup').close();
      window.scrollTo(0,0);
    } catch (e) {
      if(id===importId) msg('problem',e.message);
    } finally {
      $('run').disabled=false;
    }
  };

  $('reading').onclose = ()=>$('all-lines').replaceChildren();
  $('save').onclose = ()=>$('downloads').replaceChildren();
  $('export').onclick=()=>{
    const files=exportFiles(session.report,session.takes);
    files['goals.json']=JSON.stringify(session.goals,null,2)+'\n';
    const labels={'summary.txt':'两遍对照文字','report.json':'时间码和逐项结果','goals.json':'下次沿用的要点',
      'a.vtt':'第一遍字幕','b.vtt':'第二遍字幕'};
    $('download-note').textContent='报告包含所有要点。';
    $('downloads').replaceChildren(...['summary.txt','report.json','goals.json','a.vtt','b.vtt']
      .filter(name=>files[name]).map(name=>{
        const link=button(name==='summary.txt'&&!files['b.vtt']?'第一遍文字摘要':labels[name],()=>{
          const blob = new Blob([files[name]], {type:'text/plain;charset=utf-8'});
          const url = URL.createObjectURL(blob);
          const a = el('a');
          a.href=url; a.download=name;
          document.body.append(a); a.click(); a.remove();
          setTimeout(()=>URL.revokeObjectURL(url),30000);
          $('download-note').textContent='已请求下载 '+name+'，请查看浏览器的下载列表。';
        });
        link.append(el('small',name+' ↓'));
        return link;
      }));
    $('save').showModal();
  };
  example();
})();

