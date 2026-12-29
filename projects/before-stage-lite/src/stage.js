/* Shared by the file:// page and the CLI. No network or speech engine. */
(function (root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build(require('./compare.js'));
  else root.StageLite = build(root.StageCompare);
})(globalThis, function (cmp) {
'use strict';
const CAPTION_LIMIT = 2 * 1024 * 1024;
const GOAL_LIMIT = 65536;

function utf8(data){
  try{return new TextDecoder('utf-8',{fatal:true}).decode(data).replace(/^\uFEFF/,'');}
  catch{throw Error('文字文件需要 UTF-8 编码。');}
}
function readGoals(bytes) {
  if (bytes.byteLength > GOAL_LIMIT) throw Error('要点文件超过 64 KiB。');
  let goals;
  try { goals = JSON.parse(utf8(bytes)); }
  catch { throw Error('要点文件需要 UTF-8 编码的 JSON 数组。'); }
  return validateGoals(goals);
}
function validateGoals(goals) {
  if(!Array.isArray(goals)||goals.length<1||goals.length>8)throw Error('要点应为数组，放 1 到 8 项。');
  return goals.map((item,i)=>{
    if(typeof item==='string')item={label:item};
    if(typeof item?.label!=='string'||!item.label.trim()||item.label.length>96||
       typeof(item.keys??'')!=='string'||(item.keys||'').length>110||
       /[\u0000-\u001f]/.test(item.label+String(item.keys||'')))
      throw Error('第 '+(i+1)+' 项需要问题（最多 96 字）和可选的关键词（最多 110 字），都写在一行。');
    const goal={label:item.label.trim(),keys:(item.keys||'').trim()};
    if(!/[\p{L}\d]/u.test(goal.label)||cmp.prepare(goal).terms.length>9)throw Error('要点须有文字或数字，每项最多 9 个关键词或数字。');
    return goal;
  });
}
function parseClock(s){
  const m=/^(?:(\d{1,3}):)?([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(s);
  if(!m)throw Error('无法识别时间 '+s.slice(0,30)+'，请使用 00:00:01.200 或 00:00:01,200。');
  return +(((+(m[1]||0)*60+Number(m[2]))*60+Number(m[3]))+Number(m[4])/1000).toFixed(3);
}
function parseCaptions(s){
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s)) throw Error('字幕里有无法显示的控制字符，请另存为 UTF-8 文本。');
  const blocks=s.trim().replace(/\r\n?/g,'\n').split(/\n[ \t]*\n+/);
  const out=[];
  for(const [i,block] of blocks.entries()){
    if(i===0&&/^WEBVTT(?:\s|$)/.test(block)&&!block.includes('-->'))continue;
    if(/^NOTE(?:\s|$)/.test(block))continue;
    const rows=block.split('\n');
    if(i===0 && /^WEBVTT(?:\s|$)/.test(rows[0])) rows.shift();
    if(rows.length && !rows[0].includes('-->'))rows.shift();
    const time=rows.shift()?.trim().match(/^(\S+)\s+-->\s+(\S+)(?:\s+.*)?$/);
    if(!time)throw Error('第 '+(i+1)+' 个字幕块缺少有效时间。');
    const from=parseClock(time[1]),to=parseClock(time[2]);
    if(from>=to||to>600||from<(out.at(-1)?.from??0)||to<(out.at(-1)?.to??0))throw Error('字幕起点和终点都需依次向后排，结束晚于起点，且在 10 分钟内。');
    if(rows.some(r=>r.includes('-->'))) throw Error('第 '+(i+1)+' 个字幕块里出现了多条时间码，请在每条字幕之间留一个空行。');
    const text=rows.join(' ').replace(/<\/?(?:b|i|u|c|v|lang|ruby|rt)(?:[. \t][^<>]*)?>/gi,'').trim();
    if(!text||text.length>600)throw Error('字幕内容为空或单句过长。');
    out.push({from,to,text});
  }
  if(!out.length||out.length>1200)throw Error('请提供 1 到 1200 句带时间码的字幕。');
  return out;
}
function clock(seconds){
  const ms=Math.round(seconds*1000);
  return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60]
    .map(n=>String(n).padStart(2,'0')).join(':')+'.'+String(ms%1000).padStart(3,'0');
}
function vtt(lines){
  return 'WEBVTT\n\n'+lines.map((l,i)=>(i+1)+'\n'+clock(l.from)+' --> '+clock(l.to)+'\n'+l.text).join('\n\n')+'\n';
}

async function readTake(name, bytes) {
  if (!/\.(srt|vtt)$/i.test(name)) throw Error('请选择 SRT 或 VTT 字幕。');
  if (!bytes.byteLength || bytes.byteLength > CAPTION_LIMIT) throw Error('字幕不能为空，每份最多 2 MiB。');
  const lines = parseCaptions(utf8(bytes));
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const inputSha256 = Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('');
  return {source:'captions', lines, duration:lines.at(-1).to, inputSha256, audioSha256:null};
}
const labels={warning:'核对数字顺序或语气',missing:'没找齐指定词',apart:'关键词分散',long:'同一长句，需确认关系',near:'有相近字词',search:'没有可靠对应句',linked:'找到指定的词'};
function details(take,p) {
  const evidence=take.lines.slice(p.clip.a,p.clip.b+1).map(x=>({from:x.from,to:x.to,text:x.text}));
  const hit=p.found.filter(k=>k.indices.length).map(k=>k.name);
  return {
    status:p.status, hint:labels[p.status], where:p.where,
    hit,missing:p.missing.map(k=>k.name),warning:p.warning,
    otherNumber:p.counter?{word:p.counter.word,from:take.lines[p.counter.i].from}:null,
    clip:{from:p.clip.from,to:p.clip.to,lines:evidence},
    also:p.alternatives.map(x=>({kind:x.kind,from:take.lines[x.i].from,text:take.lines[x.i].text}))
  };
}
function chooseIndex(index,goals){
  if(index==null)return null;
  if(!Number.isInteger(index)||index<1||index>goals.length)throw Error('要点编号从 1 开始，不能超出要点数。');
  return index-1;
}

function compare(goals, takes, options = {}) {
  goals = validateGoals(goals);
  const only = chooseIndex(options.only, goals);
  const manual = chooseIndex(options.focus, goals);
  if (only != null && (!takes[1] || (manual != null && manual !== only))) {
    throw Error('--only 需要第二遍字幕，且须和 --focus 指向同一项。');
  }
  const aa = cmp.analyze(goals, takes[0]);
  const bb = takes[1] ? cmp.analyze(only == null ? goals : [goals[only]], takes[1]) : null;
  const focus=only??manual??aa.focus;
  const rows=goals.map((goal,i)=>{
    const a=aa.all[i],b=bb&&(only==null?bb.all[i]:i===only?bb.all[0]:null);
    const delta=b?cmp.delta(a,b):null;
    return {
      id:i+1,goal,a:details(takes[0],a),b:b?details(takes[1],b):null,
      added:delta?.got??[],lost:delta?.lost??[],
      scope:!bb?'single':b?'paired':'first-only'
    };
  });
  const report={
    schema:'before-stage/1',focus:focus+1,selection:only!=null?'only':manual!=null?'manual':'first-take',
    retrieval:'keywords',
    takes:takes.map(({duration,inputSha256,audioSha256,source,lines})=>({
      source,duration,inputSha256,audioSha256,lineCount:lines.length
    })),items:rows
  };
  return report;
}
function readable(r){
  const rows=r.items.slice().sort((x,y)=>(y.id===r.focus)-(x.id===r.focus));
  const out=['上台之前 · 字幕对照','先看第 '+r.focus+' 项。没找到的内容也可能换了说法。',''];
  for(const item of rows){
    out.push(item.id+'. '+item.goal.label);
    if(item.scope==='first-only')out.push('只看第一遍。这一项没有重讲。');
    for(const k of ['a','b']){
      const p=item[k];if(!p)continue;
      const lead=k.toUpperCase()+'  '+clock(p.clip.from)+' – '+clock(p.clip.to)+'  '+p.hint;
      const odd=p.otherNumber?'　另有“'+p.otherNumber.word+'”见 '+clock(p.otherNumber.from):'';
      out.push(lead+(p.missing.length?'　没找到 '+p.missing.join('、'):'')+(p.warning?'　检查“'+p.warning.cue+'”':'')+odd);
      for(const l of p.clip.lines)out.push('   '+l.text);
    }
    if(item.added.length)out.push('第二遍多找到 '+item.added.join('、'));
    if(item.lost.length)out.push('第二遍少找到 '+item.lost.join('、'));
    out.push('');
  }
  return out.join('\n');
}

function exportFiles(report, takes) {
  const out = {
    'report.json': JSON.stringify(report, null, 2) + '\n',
    'summary.txt': readable(report),
    'a.vtt': vtt(takes[0].lines)
  };
  if (takes[1]) out['b.vtt'] = vtt(takes[1].lines);
  return out;
}
return {CAPTION_LIMIT, GOAL_LIMIT, readGoals, validateGoals, readTake, parseCaptions,
        compare, clock, vtt, readable, exportFiles};
});
