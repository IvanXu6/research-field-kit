'use strict';
const {createHash} = require('node:crypto');
const {isDeepStrictEqual} = require('node:util');
const F = require('./locate.js'), P = require('./portable.js');
const hash = raw => createHash('sha256').update(raw).digest('hex');
const short = t => [...String(t||'')].slice(0,150).join('');
const labels = {
  ready:'有候选，请读上下文',present:'同样的引用还在',oneSide:'原图缺少一侧上下文',
  noGap:'新稿缺少可比较位置',repeatedImage:'旧稿同图重复',possiblyPresent:'已有相似插图',
  rewrite:'多图可能已整组换版',changedMeaning:'否定或取消等措辞有变化',changedNumber:'数字发生变化',
  changedOrder:'词序改变',tie:'多个候选相近',weak:'上下文不足',split:'两侧证据分散'
};

function analyze(old,now) {
  const previous=F.parse(old),current=F.parse(now);
  if (previous.refs.length>100 || previous.refs.length*current.gaps.length>30000)
    throw Error('一次只比较一章，最多 100 个独立图片引用和 3 万个候选组合。');
  const slots=new Map();
  const figures=previous.refs.map((ref,index)=>{
    const id='F'+(index+1);
    const precheck=F.check(previous,current,ref);
    const inputs=precheck.stop?null:F.prepare(previous,current,ref);
    const ranked=inputs?F.rank(inputs,'B'):null;
    const status=precheck.stop||ranked?.stop||'ready';
    const suspects=(ranked?.status||precheck).suspects.slice(0,6).map(f=>({path:f.path,line:f.line}));
    const picks=ranked?.scored.slice(0,3)||[];
    // The text at the best match may still describe a retired illustration.
    const nearby=picks[0]?current.rows.slice(Math.max(0,picks[0].g.fromLine-3),picks[0].g.toLine+3)
      .map(r=>short(r.raw)).filter(s=>s.trim()):[];
    slots.set(id,{ref,picks,left:inputs?.L,right:inputs?.R});
    return {id,path:ref.path,oldLine:ref.line,title:short(ref.title),status,
      reason:labels[status]||status,oldBefore:short(ref.left?.text),oldAfter:short(ref.right?.text),
      nearby,suspects,candidates:picks.map((o,j)=>({
        option:j+1,section:short(o.g.trail),between:[o.g.fromLine,o.g.toLine],
        before:short(o.g.left?.text),after:short(o.g.right?.text),mode:o.g.mode
      }))};
  });
  const plan={schema:'note-mender/plan/1',oldSHA256:hash(old),newSHA256:hash(now),figures};
  return {plan,current,slots};
}
function plan(old,now) { return analyze(old,now).plan; }
function describe(plan,review) {
  const lines=['旧稿 '+review.compare.old,'保留 '+review.compare.keeping,
    '按原样比较，旧稿有 '+review.oldOnlyLines+' 行没有在新稿中找到。改写也可能造成差异。',
    review.scope==='pair-only'?'本次只读两篇，未检查文件夹里其他文章的引用。':'其他笔记有 '+review.inbound.length+' 处明确指向旧稿。',
    '以下是可供人选择的位置。图是否仍然适用，需要看原文。',''];
  if (!plan.figures.length)lines.push('未识别出独占一行的本地插图。行内图、网上的图片和复杂语法需要另外核对。');
  for(const figure of plan.figures) {
    lines.push(figure.id+' · 旧稿第 '+figure.oldLine+' 行 · '+figure.path+' · '+figure.reason,
                '旧稿　'+figure.oldBefore+'　〔图〕　'+figure.oldAfter);
    for (const c of figure.candidates) {
      lines.push('  '+figure.id+':'+c.option+'  '+c.section+'  新稿第 '+c.between.join('、')+' 行',
                 '  '+c.before+'　〔图〕　'+c.after);
    }
    if(figure.nearby.length)lines.push('  第一处周围　'+figure.nearby.join(' ｜ '));
    for(const c of figure.suspects)lines.push('  已有引用　'+c.path+'　新稿第 '+c.line+' 行');
    lines.push('');
  }
  for(const c of review.changedLinks)lines.push('同文链接 '+c.link+' 指向 '+c.from+' 与 '+c.to+'　'+c.comparison);
  return lines.join('\n')+'\n';
}

function render(old,now,saved,{place=[],skip=[],assets={},originals={},linksOnly=false}={}) {
  const {plan,current,slots}=analyze(old,now);
  if (!isDeepStrictEqual(JSON.parse(JSON.stringify(plan)),saved)) throw Error('文稿或候选已变动。请重新 review 再决定。');
  if (!place.length && !skip.length) throw Error('请先明确 --place 或 --skip。');
  const used=new Set(),patches=[],records=[],files=new Map();
  const assigned=new Set(place.map(p=>p.id));
  for(const k of [...Object.keys(assets),...Object.keys(originals)]) {
    if(!assigned.has(k) || !Object.hasOwn(assets,k))throw Error('图片参数没有对应的放置决定。');
  }
  function take(id) {
    if (used.has(id)||!slots.has(id)) throw Error('同一个编号不能重复决定，请检查编号。');
    used.add(id);return slots.get(id);
  }
  for (const id of skip) {take(id);records.push({id,action:'skip'});}
  for (const {id,option} of place) {
    const {ref,picks,left,right}=take(id);
    const figure=plan.figures.find(x=>x.id===id);
    if (!['ready','tie'].includes(figure.status))throw Error(id+' 不适合直接放回。'+figure.reason+'。请在网页中人工核对。');
    if (!Number.isInteger(option) || !picks[option-1]) throw Error(id+' 没有该候选位置。');
    const pick=picks[option-1],gap=pick.g;
    if (F.risk(left,pick.u) || F.risk(right,pick.v))
      throw Error(id+' 此处文字可能改变了含义或数字。请到网页人工核对。');
    let to=ref.path,asset=null,proof=null;
    if (Object.hasOwn(assets,id)) {
      const file=assets[id];
      const kind=P.formatOf(file.bytes);
      if(!kind || file.bytes.length>20*1024*1024 || !/^(?:png|jpg|gif|bmp|webp|avif)$/.test(kind))
        throw Error('图片类型不受支持或超过 20 MiB。');
      if (Object.hasOwn(originals,id) && !P.identical(file,originals[id]))
        throw Error(id+' 新旧图片字节不同。请核对文件，未输出副本。');
      asset={...file,ext:kind};
      to=P.bundlePath(current,asset,Number(id.slice(1))-1);
      if (files.has(to) || !/^figures-restored(?:-\d+)?\/\d+-[\p{L}\p{N}_.-]+\.[a-z]+$/u.test(to))
        throw Error('图片路径冲突。');
      if(patches.some(p=>p.asset && P.identical(p.asset,asset)))throw Error('同一张图已选两次，请在网页手动核对。');
      files.set(to,asset.bytes);
      proof=Object.hasOwn(originals,id)?'bytes-equal':'chosen-file-only';
    } else {
      if (!linksOnly)throw Error(id+' 还没选图片。传 --asset 或明确 --links-only。');
      if (ref.path.startsWith('../') || /[\\/][.][.]\//.test(ref.raw)) throw Error('旧图指向上级目录。请显式提供图片，或到网页核对相对路径。');
      proof='link-only-unverified';
    }
    const tag=P.link(ref,to);
    patches.push(F.buildPatch(current,gap,tag,{origin:ref,asset}));
    records.push({id,action:'insert',option,between:[gap.fromLine,gap.toLine],to,proof,
                  sha256:asset?hash(asset.bytes):null});
  }
  for(const f of plan.figures)if(!used.has(f.id))records.push({id:f.id,action:'hold',status:f.status});
  const raw=patches.length?P.verified(current,patches):now;
  records.sort((a,b)=>Number(a.id.slice(1))-Number(b.id.slice(1)));
  return {raw,files,receipt:{schema:'note-mender/receipt/1',oldSHA256:plan.oldSHA256,
           newSHA256:plan.newSHA256,copySHA256:hash(raw),inserted:patches.length,records}};
}
module.exports={plan,describe,render,labels};
