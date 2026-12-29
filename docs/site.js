'use strict';
const rows=window.FIELD_KIT;
const $=id=>document.getElementById(id),el=(tag,t='',c='')=>{const e=document.createElement(tag);e.textContent=t;e.className=c;return e}
const link=(t,url,c='')=>{const a=el('a',t,c);a.href=url;return a}
const flag=(e,active)=>e.setAttribute('aria-pressed',String(active))
let zh=(new URLSearchParams(location.search).get('lang')||navigator.language).toLowerCase().startsWith('zh'),east=true,category='all'
const L=(en,cn)=>zh?cn:en, title=r=>L(r.name_en,r.title)
const groups=()=>({all:L('All','全部'), research:L('Research','科研与文献'),agents:L('Agent evaluation','Agent 评测'),delivery:L('Handoffs','文件与交付'),objects:L('Objects & images','实物与图像'),media:L('Talks & video','讲解与视频'),mcp:'MCP'})
function feature(){
 const label={counter:L(rows.length+' tools   /   example 01',rows.length+' 款工具   /   示例 01'),language:L('中文','English'),
 lead:L('A draft cites 50.00% for the east library at noon. Switch buildings to check the North shelf. Then try the same check on a PDF.','报告写着“东馆北排，中午找到书的读者占 50.00%”。切换馆区，看看这个数从哪儿来。再换一份 PDF 试试。'),
 launch:L('Open Cell Trace ↗','打开「认一格」 ↗'),browse:L('Browse the kit ↓','浏览所有工具 ↓'),
 example:L('Synthetic data','虚构数据'),table:L('Table ','表 ')+(east?'02':'01'),
 sampleTitle:L(east?'East library':'West library',east?'东馆 · 首次找到书的比例':'西馆 · 首次找到书的比例'),
 reading:east?'46.50%':'50.00%',explain:east?L('North at noon. The draft needs a correction.','东馆北排，中午时段。草稿里的数字要改。'):L('The draft has the right time but the wrong building.','这个数来自西馆。时间对了，馆区错了。'),
 west:L('West library','西馆'),east:L('East library','东馆'),toolsTitle:L('Choose a task','按任务找工具'),
 reset:L('Show all tools','查看全部工具'),top:L('Back to top ↑','回到顶部 ↑'),close:L('Close','关闭'),doc:L('English guide','中文说明')}
 for(const [k,v] of Object.entries(label))$(k).textContent=v
 $('doc').href=L('README.md','README.zh-CN.md');$('language').lang=L('zh','en')
 $('headline').replaceChildren(el('span',L('Right number,','数字找到了，')),el('em',L('wrong table.','表格找对了吗？')))
 flag($('east'),east);flag($('west'),!east)
 $('head').replaceChildren(...L(['Shelf','Morning','Noon','Evening'],['书架','上午','中午','傍晚']).map(x=>el('th',x)))
 $('cells').replaceChildren()
 const data=east?[['58.25','46.50','50.00'],['36.70','60.10','74.10']]:[['50.00','50.00','50.00'],['44.10','61.90','74.30']]
 data.forEach((d,i)=>{const tr=el('tr');tr.append(el('td',L(['North','South'],['北排','南排'])[i]));d.forEach((v,j)=>{const td=el('td',v);if(!i&&j===1)td.replaceChildren(el('strong',v));tr.append(td)});$('cells').append(tr)})
}
function details(r){
 const box=$('body'),h=t=>el('h3',t)
 $('group').textContent=groups()[r.category]+' / '+r.id
 box.replaceChildren(el('h2',title(r)),el('p',L(r.summary_en,r.intro)))
 const first=el('div','','row')
 if(r.open.includes('.html'))first.append(link(L('Open local example ↗','打开本地示例 ↗'),r.open,'primary'))
 first.append(link(L('Guide','用法'),L(r.readme,r.readme_zh)),link('SKILL.md',r.skill))
 box.append(first)
 const code=['cd '+r.cwd,r.setup,r.example].filter(Boolean).join('\n')
 const pre=el('pre',code),copy=el('button',L('Copy commands','复制命令'))
 copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(code);copy.textContent=L('Copied','已复制')}
  catch(e){const range=document.createRange();range.selectNodeContents(pre);const s=window.getSelection();s.removeAllRanges();s.addRange(range);copy.textContent=L('Selected · press Ctrl+C','已选中，请按 Ctrl+C')}
 }
 box.append(h(L('From the repository root','从仓库根目录运行')),el('p',r.dependencies),pre,copy,h(L('What to look for','预期结果')),el('p',L(r.expected,r.expected_zh)),h(L('Limits and local data','限制与数据')),el('p',L(r.limit_en,r.limit)),el('p',r.privacy))
 if(r.mcp.length)box.append(h('MCP'),el('pre',r.mcp.join('\n')))
 box.append(h(L('Test in the same folder','在同一项目目录测试')),el('pre',[r.setup_test,r.test].filter(Boolean).join('\n')))
 $('info').showModal();$('info').scrollTop=0
}
function results(){
 const query=$('find').value.toLowerCase().trim().split(/\s+/).filter(Boolean)
 const found=rows.filter(r=>{
  if(category==='mcp'?!r.mcp.length:category!=='all'&&category!==r.category)return false
  const words=[r.tags,r.name_en,r.title,r.intro,r.summary_en,r.id,r.mcp.join(' '),r.dependencies].join(' ').toLowerCase()
  return query.every(q=>words.includes(q))
 })
 $('total').textContent=L(found.length+' of '+rows.length+' tools · Download the folder before opening examples.',found.length+' / '+rows.length+' 款工具 · 解压完整目录后即可打开网页示例。')
 $('list').replaceChildren();$('reset').hidden=found.length>0
 for(let r of found){
  const a=el('article'),fig=el('figure'),img=el('img'),body=el('div','','detail'),actions=el('div','','foot')
  img.src=r.figure;img.loading='lazy';img.alt=L(r.name_en+' preview',r.title+'示例');fig.append(img)
  a.dataset.group=r.category
  let runtime=r.example.startsWith('python')?'Python':'Node.js'
  let direct=r.open.includes('.html')
  body.append(el('span',groups()[r.category]+'   /   '+runtime+(r.mcp.length?'   + MCP':''),'runtime'),el('h3',title(r)),el('p',L(r.summary_en,r.intro)))
  let b=el('button',L('How to run','运行方法'));b.setAttribute('aria-label',title(r)+' · '+b.textContent);b.onclick=()=>details(r)
  actions.append(link(direct?L('Open example ↗','打开示例 ↗'):L('Read guide ↗','查看说明 ↗'),direct?r.open:L(r.readme,r.readme_zh)),b)
  body.append(actions);a.append(fig,body);$('list').append(a)
 }
}
function select(k){
 category=k;for(let b of $('filters').children)flag(b,b.dataset.key===k)
 results()
}
function draw(){
 document.documentElement.lang=L('en','zh-CN')
 feature()
 $('filters').replaceChildren()
 for(let [key,name] of Object.entries(groups())){const b=el('button',name);b.dataset.key=key;b.onclick=()=>select(key);$('filters').append(b)}
 $('find').placeholder=L('Search PDF, swap, CSV…','查找 PDF、换序、表格…')
 $('find').setAttribute('aria-label',L('Search tools','搜索工具'))
 select(category)
}
$('close').onclick=()=>$('info').close()
$('language').onclick=()=>{zh=!zh;draw()}
$('reset').onclick=()=>{$('find').value='';select('all');$('find').focus()}
$('find').oninput=results
$('west').onclick=()=>{east=false;feature()}
$('east').onclick=()=>{east=true;feature()}
draw()
