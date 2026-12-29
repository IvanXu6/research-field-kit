/* Two real cuts in a read-only rehearsal. We send only a final decision.
   All film rendering stays in this page, including both sides of playback. */
import {frame} from './art.js';
import {nameOf,atLine} from './stories.js';
import {canvas,sourceOf,moveTo,parseSrt,stamp} from './media.js';

const methods=['simple','ensemble'];
const title={simple:'一条规则',ensemble:'综合剪法'};
const shortQuote=(s,n=14)=>'“'+(Array.from(s).length>n?Array.from(s).slice(0,n).join('')+'…':s.replace(/[。]$/,'')||s)+'”';
const sample=story=>({film:story.id,lines:story.lines});
const central=r=>Math.round(r.start+.43*(r.end-r.start));
const secs=row=>((row.end-row.start)/1000).toFixed(2)+' 秒';
const which=(f,n)=>'第 '+(n+1)+' 句 · '+nameOf(f,f.lines[n].side);

export function rehearse({panel,content,show,el,act,icon,lock,request,commit,alertMsg,
                           film,index,cam,next,alreadyTaught,masks,modeOnly=false}){
  show(modeOnly?'用原来的示范，换种剪法':'还会改到哪一句？');
  panel.classList.add('rehearsing');
  const root=el('div','rehearsal');
  content.append(root);
  const cue=el('div','proposal'),selector=el('div','switch-film'),sampleArea=el('div','samples'),
        focus=el('div','where'),ask=el('div','offer'),buttons=el('div','accepts'),
        summary=el('p','scope-line smallprint'),settings=el('details','notes'),suggestion=el('details','notes suggest-more');
  suggestion.id='suggestedPeek';suggestion.hidden=true;
  root.append(cue,selector,focus,sampleArea,ask,buttons,summary,suggestion,settings);
  const sides=[film,next], originalNext=next;
  let result,extra=null,protect=[],channel=0,position=0,stale=0,stop=null,active=true,writing=false;
  const ids=[[],[]], current=()=>sides[channel];
  const live=()=>active&&root.isConnected&&panel.open;
  const question=()=>result.options.candidates.find(x=>x.index===position);
  const describe=n=>n?'另改 '+n+' 句':'其余不动';
  const hold=()=>{++stale;stop?.();stop=null};
  const remove=()=>{
    active=false;hold();
    panel.classList.remove('rehearsing');
    panel.removeEventListener('keydown',keys);
  };
  const keys=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||!result||e.target.matches('input,select,summary'))return;
    if(['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();step(e.key==='ArrowLeft'?-1:1);
    }
  };
  panel.addEventListener('keydown',keys);
  function data(){
    const a=modeOnly?{modeOnly:true}:{shot:cam,index,protect};
    if(sides[1])a.future=sample(sides[1]);
    if(extra)a.extra=extra;
    return a;
  }
  function save(engine){
    if(!live()||writing)return;
    lock(async()=>{
      writing=true;hold();
      try{
        const action=engine?{op:'commit',engine,...data()}:{op:'set',index,shot:cam,teach:false};
        await commit(action);
      }finally{writing=false}
    });
  }
  function update(nextExtra=extra, future=sides[1], visitNext=false, pendingKeep=protect, refocus=null){
    lock(async()=>{
      hold();
      root.setAttribute('aria-busy','true');
      root.inert=true;
      try{
        const req=modeOnly?{op:'preview',modeOnly:true}:{op:'preview',shot:cam,index,protect:pendingKeep};
        if(future)req.future=sample(future);
        if(nextExtra)req.extra=nextExtra;
        const draft=await request(req);
        if(!live())return;
        root.querySelector('.loading')?.remove();
        content.querySelector('#message')?.remove();
        sides[1]=future;result=draft;extra=nextExtra;protect=pendingKeep;
        for(const [k,scene] of result.scenes.entries()){
          // Show actual disagreements first. Two methods may also agree to
          // move a camera together, which deserves just as much visibility.
          const spots=new Set([...scene.differs,...scene.changes.simple,...scene.changes.ensemble]);
          ids[k]=[...spots];
          if(k===0&&!modeOnly)ids[k].sort((a,b)=>Number(masks[b]===masks[index])-Number(masks[a]===masks[index]));
        }
        if(!future)ids[1]=[];
        channel=visitNext&&future?1:ids[0].length?0:ids[1].length?1:0;
        position=first(channel);
        if(refocus!==null){channel=0;position=refocus}
        drawHeader();drawOptions();drawScene();
        panel.scrollTop=0;
      }catch(e){
        if(!live())return;
        if(!result)root.replaceChildren(el('p','smallprint','还没有保存。关闭窗口可以重新选择。'));
        throw e;
      }finally{
        root.removeAttribute('aria-busy');root.inert=false;
      }
    });
  }
  function first(k){return ids[k][0]??(k?result.options.unseen?.index??0:index)}
  function see(k,i){
    if(!live()||!result.scenes[k])return;
    channel=k;position=i??first(k);drawScene();
  }
  function step(offset){
    const list=ids[channel];if(!list.length)return;
    const i=list.indexOf(position);
    see(channel,list[i<0?0:(i+offset+list.length)%list.length]);
  }
  function drawHeader(){
    const choice=modeOnly?'保留现有示范和指定机位，只换这本的剪法。':'第 '+(index+1)+' 句 '+shortQuote(film.lines[index].text,10)+' 拍'+nameOf(film,cam);
    cue.replaceChildren(el('span','grow',choice));
    if(extra){
      const f=sides[extra.next?1:0],txt=shortQuote(f.lines[extra.index].text,8);
      const undo=act('撤掉补教',()=>update(null), 'undo','quiet');
      undo.id='dropExtra';
      const again=el('small','',(extra.next?' 下部':'')+' 第 '+(extra.index+1)+' 句 '+txt+' 拍'+nameOf(f,extra.shot));
      cue.firstChild.append(again);cue.append(undo);
    }else if(!modeOnly){
      const one=act('只改第 '+(index+1)+' 句',()=>save(null),null,'soft local-action');
      one.id='keepLocal';
      one.title='保留原来的示范和所有其他镜头';
      cue.append(one);
    }
    if(protect.length){
      const saved=el('div','keep-list');
      saved.append(el('small','','照旧，不参与学习'));
      for(const n of protect){
        const reset=act('第 '+(n+1)+' 句',()=>update(extra,sides[1],false,protect.filter(j=>j!==n),n),'x','quiet');
        reset.title='取消保留第 '+(n+1)+' 句';
        reset.setAttribute('aria-label',reset.title);
        reset.dataset.restore=n;
        saved.append(reset);
      }
      cue.firstChild.append(saved);
    }
    selector.replaceChildren();
    const group=el('div','segment movies');
    for(const [k,s] of result.scenes.entries()){
      const f=sides[k],label=k===0?'本片':'下部';
      const button=act('',()=>see(k),null,'grow');
      button.dataset.film=k;
      const filmName=el('span','one-line',label+' · '+f.title);
      button.title=f.title;
      button.append(filmName);
      group.append(button);
    }
    selector.append(group);
    const file=el('input');file.type='file';file.accept='.srt';file.hidden=true;
    file.id='nextSrt';
    file.onchange=async()=>{
      if(!file.files?.length)return;
      const input=file.files[0];file.value='';
      try{
        if(input.size>1200000)throw Error('请选一份 1 MB 以内的字幕。');
        const lines=parseSrt(await input.text(),600000);
        if(!live()||!file.isConnected)return;
        if(lines.at(-1).end-lines.at(-1).start<1)throw Error('请选 10 分钟以内的片段。');
        const f={id:'srt',title:input.name.replace(/\.srt$/i,'')||'字幕',
                 cast:['左边','右边'],lines,onlyText:true};
        update(extra,f,true);
      }catch(e){if(live())alertMsg(e)}
    };
    if(!extra?.next){
      const swap=act(sides[1]?.onlyText?'移除字幕':'用下部字幕',()=>{
        if(sides[1]?.onlyText)update(extra,originalNext);else file.click();
      },null,'quiet srt-swap');
      selector.append(file,swap);
    }
    summary.textContent='选定后，这本剪法会沿用到其他片子。'+(alreadyTaught?'这句原有的选择会被替换。':'')+
      (extra?'两次选择一起保存，可一次撤销。':'关闭窗口不保存。');
    buttons.replaceChildren();
    for(const method of methods){
      const choose=act((modeOnly&&method===result.engine?'沿用':'用')+title[method],()=>save(method),null,'action');
      choose.dataset.accept=method;
      const counts=result.scenes.map((s,k)=>k?(s.changes[method].length?'下部改 '+s.changes[method].length+' 句':'下部不变'):
        describe(s.changes[method].length));
      const box=el('div','accept');
      box.append(el('small','',counts.join(' · ')),choose);buttons.append(box);
    }
  }
  function drawOptions(){
    const from=title[result.engine], o=result.options;
    const detail=el('summary','','两种剪法怎么算？');
    settings.replaceChildren(detail,el('p','','这本原来用「'+from+'」。一条规则从 25 种剪法里选最符合示范的一条。这次选中“'+result.rule+'”。其他情况跟着开口的人。'),
      el('p','','综合剪法让 451 种候选按示范投票，再根据前后镜头减少来回跳切。两边都会保留你指定的机位。'),
      el('p','','“另改”只数你没指定、比保存前换了机位的台词。下部按当前打开的片子或你选的字幕试算。界面没有检查其他影片。'));
    if(sides[1]?.onlyText)settings.append(el('p','','下部只有字幕，按一段新素材预演。不含手动指定和取景。字幕这次用完就丢弃。'));
    if(o.n>1){
      settings.append(el('p','','还有 '+o.n+' 种单规则都能解释示范。补问会轮流假设每一种是真偏好，试算多教一句后，单规则在'+(sides[1]?'下部':'这部片')+'可能少错多少句。每种假设权重相等。'));
    }
    if(o.n===0)settings.append(el('p','','没有一条单规则能解释全部示范。此时只比画面，不推荐再问哪一句。'));
  }
  function drawScene(){
    hold();
    const f=current(), scene=result.scenes[channel], row=f.lines[position];
    const list=ids[channel], rank=list.indexOf(position), diff=scene.differs.includes(position);
    for(const b of selector.querySelectorAll('[data-film]'))b.setAttribute('aria-pressed',Number(b.dataset.film)===channel);
    const track=el('div','track'), label=el('span','grow');
    label.textContent=which(f,position)+'说 · '+secs(row)+' · 原拍'+nameOf(f,scene.before[position]);
    track.append(label);
    if(list.length>1||rank<0&&list.length){
      for(const delta of [-1,1]){
        const b=act('',()=>{step(delta);focus.querySelector('[data-step="'+delta+'"]')?.focus({preventScroll:true})},
                    delta===-1?'prev':'next','square');
        b.setAttribute('aria-label',delta===-1?'上一处变化':'下一处变化');
        b.dataset.step=delta;
        if(delta===1)track.append(el('span','fraction',rank>=0?(rank+1)+' / '+list.length:'变化'));
        track.append(b);
      }
    }
    const caption=el('div','now-saying'), details=el('div','grow');
    const sentence=el('strong','',shortQuote(row.text,40));
    sentence.title=row.text;
    const captionRow=el('span','motive',diff?'两种剪法选了不同镜头':rank>=0?'两种都会改这句':channel===0&&protect.includes(position)?'你保留了这一句':
      scene.locked.includes(position)&&list.length===0?'本片其余镜头不变':list.length===0?'这段没有镜头会变':'再看这一句');
    caption.append(details);details.append(captionRow,sentence);
    focus.setAttribute('aria-live','polite');
    focus.replaceChildren(track,caption);
    const windows=methods.map(method=>{
      const holder=el('figure','proposal-frame');
      const tag=el('figcaption'), text=el('b'),name=el('span','',title[method]);
      tag.append(name,text);
      const cn=canvas(640,360);cn.dataset.preview=method;
      const diagram=el('div','subtitle-only');diagram.setAttribute('aria-hidden','true');
      for(const [side,name] of [['L','左'],['R','右']]){
        const person=el('span','',name);person.dataset.side=side;diagram.append(person);
      }
      holder.append(f.onlyText?diagram:cn,tag);
      return {holder,cn,method,diagram,text,name};
    });
    sampleArea.replaceChildren(...windows.map(w=>w.holder));
    drawAsk();
    const showShot=(j,src=null)=>{
      const agree=scene.simple[j]===scene.ensemble[j];
      const changed=scene.before[j]!==scene.simple[j];
      for(const w of windows){
        const prior=agree&&w.method==='simple';
        const shot=prior?(changed||f.onlyText?scene.before[j]:'W'):scene[w.method][j];
        const camera=nameOf(f,shot);
        const desc=prior?(changed||f.onlyText?'原来的镜头':'双人原片'):agree?'两种剪法相同':title[w.method];
        if(w.name.textContent!==desc)w.name.textContent=desc;
        if(w.text.textContent!=='拍'+camera)w.text.textContent='拍'+camera;
        w.text.dataset.changed=!prior&&scene.before[j]!==shot;
        w.cn.setAttribute('aria-label',desc+'拍'+camera);
        w.diagram.dataset.camera=shot;
        if(src)frame(w.cn.getContext('2d'),src,shot,f.framing);
      }
    };
    showShot(position);
    if(f.onlyText){
      captionRow.textContent+=' · 仅看字幕';
      return;
    }
    const play=act('连着看',null,'play','soft rehearsal-play');
    play.id='tryPlay';play.title='从前一句播放到后一句，对比两版切点';
    caption.append(play);
    const generation=stale,where=position;
    const valid=()=>generation===stale&&live();
    const art=canvas(1600,900), video=f.video?el('video'):null;
    let playing=false, raf=0, marker=-1;
    const explanation=captionRow.textContent;
    if(video){video.preload='auto';video.playsInline=true;video.muted=f.video.muted;video.src=f.url}
    const render=t=>{
      if(!valid())return;
      const j=atLine(f.lines,t);
      if(marker!==j){
        marker=j;
        label.textContent=which(f,j)+'说 · '+secs(f.lines[j])+' · 原拍'+nameOf(f,scene.before[j]);
        sentence.textContent=shortQuote(f.lines[j].text,40);
        captionRow.textContent=playing?stamp(t)+' · '+(scene.simple[j]===scene.ensemble[j]?'两版相同':'两版不同'):explanation;
      }
      showShot(j,video||sourceOf(f,t,art));
    };
    const problem=e=>{
      if(valid()){playing=false;play.disabled=true;alertMsg(e)}
    };
    const still=async()=>{
      playing=false;
      play.disabled=true;
      cancelAnimationFrame(raf);
      const t=central(row);
      if(video){video.pause();await moveTo(video,t)}
      if(!valid())return;
      marker=-1;render(t);
      play.replaceChildren(icon('play'),'连着看');play.disabled=false;
    };
    stop=()=>{
      cancelAnimationFrame(raf);
      if(video){video.pause();video.removeAttribute('src');video.load()}
    };
    play.onclick=async()=>{
      try{
        if(playing){await still();return}
        const from=f.lines[Math.max(where-1,0)].start, to=f.lines[Math.min(where+1,f.lines.length-1)].end;
        play.disabled=true;
        if(video){await moveTo(video,from);if(!valid())return;await video.play()}
        if(!valid())return;
        const epoch=performance.now()-from;
        playing=true;play.disabled=false;play.replaceChildren(icon('pause'),'停回这句');
        marker=-1;
        const tick=now=>{
          if(!playing||!valid())return;
          const t=video?video.currentTime*1000:Math.max(from,now-epoch);
          if(t>=to||video?.ended){still().catch(problem);return}
          render(t);raf=requestAnimationFrame(tick);
        };
        raf=requestAnimationFrame(tick);
      }catch(e){problem(e)}
    };
    still().catch(problem);
  }
  function drawAsk(){
    ask.replaceChildren();
    suggestion.hidden=true;suggestion.open=false;suggestion.replaceChildren();
    const f=current(),o=result.options, row=f.lines[position];
    const picked=channel===0?(sides[1]?o.next:o.here):null;
    const q=channel===0?question():null;
    const scene=result.scenes[channel], open=!scene.locked.includes(position)&&!extra&&!f.onlyText;
    const tip=el('div','clue');
    const go=(label,k,j)=>{
      const btn=act(label,()=>{see(k,j);focus.scrollIntoView({block:'nearest'});
        (ask.querySelector('.teach-also')||focus.querySelector('button'))?.focus({preventScroll:true})},'arrow','quiet jump-cue');
      btn.dataset.jump=k+'-'+j;return btn;
    };
    const collision=!modeOnly&&channel===0&&position!==index&&masks[position]===masks[index]&&!scene.locked.includes(position);
    const consequence=()=>{
      if(!o.example||picked==null)return '';
      const dest=sides[1]||film;
      const {count,shots,index:j}=o.example;
      const options=Object.entries(shots);
      const [from,to]=options[0], [other,change]=options.find(([,c])=>c!==to);
      return '按单规则试算，你给第 '+(picked+1)+' 句选谁，会影响'+(sides[1]?'下部':'本片另外')+' '+count+' 句。比如'+(sides[1]?'下部':'本片')+'第 '+(j+1)+' 句，你选'+
        nameOf(film,from)+'，那句拍'+nameOf(dest,to)+'。选'+nameOf(film,other)+'，那句拍'+nameOf(dest,change)+'。';
    };
    if(modeOnly){
      tip.append(el('p','','一条规则会用“'+result.rule+'”。综合剪法会同时考虑其他解释和前后切换。'));
      ask.append(tip);
      return;
    }else if(channel===0&&protect.includes(position)){
      tip.append(el('p','gold','第 '+(position+1)+' 句会保留原来的镜头，只在本片生效。点上方的「× 第 '+(position+1)+' 句」可以取消。'));
    }else if(collision){
      tip.append(el('p','','这句和第 '+(index+1)+' 句的线索一样。看一眼原镜头，有没有你想留下的表情？'));
    }else if(result.conflict){
      tip.append(el('p','warn','线索一样，你选过不同机位。这组只保留指定画面，其他句子不学它。'));
    }else if(o.n===0){
      tip.append(el('p','warn','一条规则解释不完这些示范。若这次只是例外，可以只改第 '+(index+1)+' 句。'));
    }else if(extra){
      tip.append(el('p','',o.n===1?'加上这句，能解释示范的单规则只剩一条。':
        '已试算补教后的两版。仍有 '+o.n+' 种单规则说得通。'));
    }else if(o.unseen&&channel===1&&position===o.unseen.index){
      const {a,b,shots}=o.unseen;
      const test=a.includes('短句插在')&&b.includes('不超过')?
        '问遍本片也分不清。这句够短，却没夹在同一人的两句之间。只避开短插话会拍'+nameOf(f,shots[0])+'，所有短句都算就拍'+nameOf(f,shots[1])+'。':
        '问遍本片也分不清。按“'+a+'”，这里拍'+nameOf(f,shots[0])+'。按“'+b+'”，拍'+nameOf(f,shots[1])+'。';
      tip.append(el('p','',test));
    }else if(q&&picked===position&&o.example){
      tip.append(el('p','',consequence()));
    }else if(q&&Object.keys(q.reasons).length>=2){
      const parts=Object.entries(q.reasons);
      const labels=parts.map(([shot,rule])=>[nameOf(f,shot),rule]);
      const [a,b]=labels;
      let message='示范也符合这两种解释。按“'+a[1]+'”拍'+a[0]+'，按“'+b[1]+'”拍'+b[0]+'。';
      if(a[1].includes('短句插在')&&b[1].includes('台词夹在')){
        message='如果只避开短插话，长句还拍'+a[0]+'。如果只看前后是谁在说，这句就拍'+b[0]+'。';
        if(b[0]==='双人')message='只给短插话双人镜头，这句拍'+a[0]+'。只看前后是谁说话，这句也会拍双人。';
      }else if(a[1].includes('附和')&&b[1].includes('短句插在')){
        message='只对附和破例，这句拍'+a[0]+'。如果短插话都一样处理，就拍'+b[0]+'。';
      }
      tip.append(el('p','',message));
    }else if(o.n===1){
      tip.append(el('p','','在 25 种单规则里，只剩“'+result.rule+'”能解释这次和以往的示范。'));
    }else if(o.same_here&&!o.unseen){
      tip.append(el('p','','还有几种解释，但问遍本片其余台词，也分不出它们。'));
    }else{
      tip.append(el('p','','“'+result.rule+'”是 '+o.n+' 种说得通的单规则之一。'));
    }
    ask.append(tip);
    if(!extra&&o.unseen&&!(channel===1&&position===o.unseen.index)){
      const s=o.unseen, dest=sides[1];
      const box=el('div','optional');
      box.append(el('span','grow','还有两个解释，本片里怎么问都分不清。'),
        go('看下部的'+shortQuote(dest.lines[s.index].text,7),1,s.index));
      ask.append(box);
    }
    if(!extra&&!o.unseen&&picked!==null&&picked!==position&&o.example){
      suggestion.hidden=false;
      const details=el('summary','','还想教一句？看看第 '+(picked+1)+' 句会影响哪里');
      const why=el('p','',shortQuote(film.lines[picked].text,22)+'。'+consequence());
      suggestion.append(details,why,go('试第 '+(picked+1)+' 句',0,picked));
    }
    const canProtect=channel===0&&!scene.locked.includes(position)&&ids[0].includes(position);
    if(open||canProtect){
      const area=el('div','optional');
      if(canProtect){
        const keep=act('第 '+(position+1)+' 句照旧',()=>update(extra,sides[1],false,[...protect,position],position),'check','quiet protect');
        keep.id='preserveShot';
        keep.title='保留第 '+(position+1)+' 句原来的机位，不作为示范';
        area.append(keep);
      }
      if(!open||collision){ask.append(area);return}
      if(!canProtect&&channel===0&&picked===position&&ids[0].length){
        area.append(go('回到之前的变化',0,first(0)));
      }
      const expander=act('也教'+(channel===1?'下部':'')+'第 '+(position+1)+' 句',()=>{
        choose.hidden=!choose.hidden;
        expander.setAttribute('aria-expanded',!choose.hidden);
        if(!choose.hidden){choose.querySelector('button').focus({preventScroll:true});choose.scrollIntoView({block:'nearest'})}
      },'plus','quiet teach-also');
      expander.setAttribute('aria-expanded','false');
      const choose=el('div','teach-picks');choose.hidden=true;
      for(const shot of ['L','R','W']){
        const b=act(nameOf(f,shot),()=>update({index:position,shot,next:channel===1}),null,'soft');
        b.dataset.extra=shot;b.title=shortQuote(row.text,18)+' 拍'+nameOf(f,shot);
        choose.append(b);
      }
      area.append(expander);
      ask.append(area,choose);
    }
  }
  root.append(el('p','loading smallprint','正在试剪，尚未保存…'));
  update();
  return remove;
}
