/* Deterministic spectral desk. Same code path for files, browser and terminal. */
(function(g){
'use strict';
const node=typeof module!=='undefined';
const C=node?require('./color.js'):g.Optics;
const M=node?require('./model.js'):g.SpectralFit;
const standard=node?require('../reference/observer.js'):g.CIEObserver;

const fmt='spectral-desk/work-1',version='1.1.0';
const names={lamps:'灯谱',materials:'反射谱',calibration:'色卡反射谱',rgb:'色卡 RGB',spots:'待测 RGB',reading:'精测反射谱',gray:'灰阶复拍'};
const expect=(ok,msg)=>{if(!ok)throw Error(msg)};
const mean=x=>x.reduce((a,b)=>a+b,0)/x.length;
const lowerMin=arr=>arr.indexOf(Math.min(...arr));
const cleanKey=k=>k.trim().normalize('NFC');
const num=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
function rows(text,key){
  expect(typeof text==='string'&&text.length>0&&text.length<6e6,'请提供 '+names[key]+'，UTF-8 文本不超过 6 MB。');
  const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(l=>l.trim());
  expect(lines.length>1,names[key]+' 缺少数据行。');
  const delim=lines[0].includes('\t')?'\t':',';
  const out=lines.map(s=>s.split(delim).map(v=>cleanKey(v.replace(/^"([^"]*)"$/,'$1'))));
  const bad=out.findIndex(r=>r.length!==out[0].length);
  expect(bad===-1,names[key]+' 第 '+(bad+1)+' 行的列数不同，名称里请勿使用逗号。');
  return out;
}
function number(value,min,max,where){
  const x=Number(value);
  expect(num.test(value)&&Number.isFinite(x)&&x>=min&&x<=max,where+' 需要 '+min+' 到 '+max+' 之间的数值。');
  return x;
}
function unique(ids,key){
  expect(new Set(ids).size===ids.length,names[key]+' 里有重复的名称。');
  expect(ids.every(n=>n.length>0&&n.length<=60&&!/^[=@+－＝＠-]|[<>"\x00-\x1f,]/.test(n)),names[key]+' 名称无效，请填 1 至 60 个字符的简短名称。');
}
function spectrum(text,key,maxCols=128){
  const [header,...body]=rows(text,key),ids=header.slice(1);
  expect(header[0].toLowerCase()==='nm'&&ids.length>0&&ids.length<=maxCols,names[key]+' 首列需为 nm，后接 1 至 '+maxCols+' 列读数。');
  unique(ids,key);
  const x=[],cols=ids.map(()=>[]),max=key==='lamps'?1e12:1;
  expect(body.length<=4001,names[key]+' 采样点过多，请先整理波长。');
  body.forEach((row,i)=>{
    const nm=number(row[0],0,5000,names[key]+'第 '+(i+2)+' 行波长');
    if(i)expect(nm>x[i-1]&&nm-x[i-1]<=10+1e-8,names[key]+' 的波长需递增，相邻间隔不超过 10 nm，检查 '+nm+' nm。');
    x.push(nm);
    cols.forEach((v,j)=>v.push(number(row[j+1],0,max,ids[j]+' · '+nm+' nm')));
  });
  return {x,ids,cols};
}
function fits(a,start,end){return a.x[0]<=start&&a.x.at(-1)>=end}
function dataAt(table,start,end){
  return table.ids.map((id,k)=>{
    const list=Array.from({length:end-start+1},(_,i)=>C.interpolate(table.cols[k],table.x,start+i));
    return {id,spectrum:list};
  });
}
function rgb(text,key){
  const [headers,...values]=rows(text,key);
  expect(headers.join(',').toLowerCase()==='id,r,g,b',names[key]+' 表头需要 id,r,g,b。');
  const ids=values.map(r=>r[0]);unique(ids,key);
  return values.map(([id,...v])=>({id,rgb:v.map(x=>number(x,0,255,id+' 三通道读数'))}));
}
function readGray(text) {
  const [headers,...values]=rows(text,'gray');
  expect(headers.join(',').toLowerCase()==='id,r0,g0,b0,r1,g1,b1','灰阶表头需要 id,r0,g0,b0,r1,g1,b1。');
  expect(values.length>=2&&values.length<=12,'请给两张照片中相同的 2 至 12 个灰格。');
  unique(values.map(v=>v[0]),'gray');
  const samples=values.map(([id,...v])=>({id,rgb:v.map(x=>number(x,0,255,id+' 灰阶'))}));
  const linear=v=>v<=.04045*255?v/(255*12.92):((v/255+.055)/1.055)**2.4;
  function test(delta){
    return [0,1,2].map(j=>{
      const valid=samples.filter(({rgb:r})=>[r[j],r[j+3]].every(x=>x>delta&&x<255-delta));
      const intervals=valid.map(({id,rgb:r})=>({
        id,lo:linear(r[j]-delta)/linear(r[j+3]+delta),
        hi:linear(r[j]+delta)/linear(r[j+3]-delta)
      }));
      const lo=intervals.length?Math.max(...intervals.map(x=>x.lo)):null;
      const hi=intervals.length?Math.min(...intervals.map(x=>x.hi)):null;
      return {channel:'RGB'[j],intervals,lo,hi,valid:intervals.length===samples.length,conflict:intervals.length>1&&lo>hi};
    });
  }
  const checks=test(1),loose=test(2);
  const span=[0,1,2].map(i=>{const v=samples.map(a=>a.rgb[i]);return Math.max(...v)-Math.min(...v)});
  const state=checks.some(v=>!v.valid)||Math.min(...span)<5?'unusable':checks.some(v=>v.conflict)?'retake':'compatible';
  return {checks,loose,state};
}
function parse(job){
  expect(job&&job.format===fmt&&['compare','measure','gray'].includes(job.task),'需要完整的光谱工作单，或按模板输入表格。');
  const fields={compare:['lamps','materials'],measure:['lamps','calibration','rgb','spots','reading','gray'],gray:['gray']}[job.task];
  expect(job.tables&&typeof job.tables==='object'&&!Array.isArray(job.tables),'工作单缺少 tables。');
  expect(Object.keys(job.tables).every(x=>fields.includes(x)),'工作单里有不属于当前模式的表。');
  const tables={};
  for(const k of fields){
    if(job.task==='measure'&&['reading','gray'].includes(k)&&!job.tables[k])continue;
    expect(typeof job.tables[k]==='string'&&job.tables[k].length>0&&job.tables[k].length<=6e6,'缺少'+names[k]+'或文件过大。');
    tables[k]=job.tables[k];
  }
  const goal=job.goal??'worst',band=job.band??'auto';
  expect(['worst','average'].includes(goal)&&!(job.task==='measure'&&goal!=='worst'),'精测建议固定按最大变化计算。');
  expect(['auto','380-780','400-700'].includes(band),'波段仅支持 auto、380-780 或 400-700。');
  return {format:fmt,task:job.task,goal,band,tables,synthetic:job.synthetic===true};
}
/** Exactly tied optima stay undecided, including duplicate normalized spectra. */
function choose(cost,locked=false) {
  const best=Math.min(...cost);
  const tied=cost.map((n,i)=>n-best<=1e-9?i:-1).filter(i=>i>=0);
  return locked||tied.length!==1?null:tied[0];
}
function run(job){
  const data=parse(job),{tables,task,band,goal}=data;
  const info={version,task,synthetic:data.synthetic,gray:tables.gray?readGray(tables.gray):null};
  if(task==='gray')return info;
  const observer=standard.get();
  const lights=spectrum(tables.lamps,'lamps',65);
  const samples=task==='compare'?spectrum(tables.materials,'materials',256):spectrum(tables.calibration,'calibration',200);
  expect(lights.cols.length>=2,'灯谱第一列读数为原灯，请再加至少一盏候选灯。');
  const wide=[lights,samples].every(t=>fits(t,380,780));
  const [start,end]=band==='auto'?(wide?[380,780]:[400,700]):band.split('-').map(Number);
  expect([lights,samples].every(t=>fits(t,start,end)),'灯与材料的波长都需要覆盖 '+start+' 至 '+end+' nm。');
  // Keep the band fixed after the user supplies a reading. Do not truncate the baseline.
  const [old,...candidates]=dataAt(lights,start,end).map(p=>{
    const light=C.lamp(p.spectrum,observer,start-360);
    expect([...light.white,...light.spd].every(v=>Number.isFinite(v))&&light.white.every(v=>v>1e-8),'灯谱亮度过小或过于单一，请检查单位。');
    return {id:p.id,...light};
  });
  const describe=lamp=>({id:lamp.id,uv:lamp.uv,white:lamp.white,duv:C.distance(old.uv,lamp.uv),
    powerDistance:C.distance(old.spd,lamp.spd)/Math.sqrt(end-start+1)});
  const materials=dataAt(samples,start,end);
  Object.assign(info,{band:start+'-'+end,goal,reference:describe(old),candidates:candidates.map(describe)});
  if(task==='compare'){
    const points=materials.map(({id,spectrum})=>{
      const lab=old.lab(spectrum),colors=candidates.map(c=>c.lab(spectrum));
      const delta=colors.map(v=>C.de(lab,v));
      return {id,lab,colors,delta,individual:choose(delta)};
    });
    const evaluations=candidates.map((d,i)=>{
      const values=points.map(p=>p.delta[i]),worst=Math.max(...values);
      return {average:mean(values),worst,critical:points[values.indexOf(worst)].id};
    });
    const cost=evaluations.map(e=>e[goal]);
    return {...info,points,evaluations,cost,choice:choose(cost)};
  }
  expect(candidates.length===2,'只量一处需要三盏灯。第一盏是原灯，后两盏是备选。');
  expect(materials.length>=12,'请提供至少 12 个成对的色卡位置。');
  const raw=rgb(tables.rgb,'rgb'),spots=rgb(tables.spots,'spots');
  expect(raw.length===materials.length,'色卡光谱和 RGB 的条目数不同。');
  expect(spots.length>=2&&spots.length<=32,'请给 2 至 32 个展品位置。');
  const map=new Map(raw.map(x=>[x.id,x.rgb]));
  const pairs=materials.map(({id,spectrum})=>{
    expect(map.has(id),'色卡 RGB 中找不到 '+id+'。按名称匹配，不按行号匹配。');
    return {id,spectrum,rgb:map.get(id)};
  });
  let reading=null;
  if(tables.reading){
    const measured=spectrum(tables.reading,'reading',1);
    expect(fits(measured,start,end),'精测也需覆盖 '+start+' 至 '+end+' nm。要缩短波段，请把整单改为短波段重算。');
    reading=dataAt(measured,start,end)[0];
  }
  const shift=r=>{const ref=old.lab(r);return candidates.map(c=>C.de(ref,c.lab(r)))};
  const fit=M.assess(pairs,spots,shift,reading);
  const blocked=info.gray&&info.gray.state!=='compatible'?'gray':fit.points.some(p=>p.outside)?'outside':null;
  const finalCost=fit.updated?.cost||fit.cost;
  return {...info,...fit,blocked,priorChoice:choose(fit.cost,blocked),choice:choose(finalCost,blocked),
    action:blocked?'retake':fit.updated?'review':fit.skip?'hold':'measure'};
}
/** UTF-8 CSV, one row per test/sample and candidate. */
function toCSV(report){
  const rows=[];
  const lamps=report.candidates||[];
  const tag=report.synthetic?'含合成示例':'外部表格';
  if(report.task==='compare'){
    rows.push(['来源','原灯','候选灯','波段 nm','目标','整组选择','样品','ΔE00','最大变化','平均变化','变化最大的样品','白点距离','归一化灯谱距离']);
    lamps.forEach((c,i)=>{
      const d=report.evaluations[i];
      for(const p of report.points)rows.push([tag,report.reference.id,c.id,report.band,report.goal,
        lamps[report.choice]?.id??'并列',p.id,p.delta[i],d.worst,d.average,d.critical,c.duv,c.powerDistance]);
    });
  } else if(report.task==='measure'){
    rows.push(['来源','原灯','候选灯','波段 nm','操作','暂停原因','初估选灯','精测后选灯','位置','预计色差','预计波动','预计改善','会改选的情形','情形数','最值得量','波动最大','该处实测推算色差','初估整组','精测后整组','色卡留一误差','灰阶检查']);
    lamps.forEach((c,i)=>report.points.forEach((p,j)=>{
      const a=report.updated;
      rows.push([tag,report.reference.id,c.id,report.band,report.action,report.blocked??'',
        lamps[report.priorChoice]?.id??'未选',a?(lamps[report.choice]?.id??'未选'):'',
        p.id,p.predicted[i],p.spread[i],p.value,p.wouldSwitch,p.possibilities,
        !report.blocked&&!report.skip&&report.suggestion===j?'建议':'',report.uncertain===j?'是':'',
        a?.index===j?a.reading[i]:'',report.cost[i],a?.cost[i]??'',report.looRmse,report.gray?.state??'未查']);
    }));
  } else {
    rows.push(['来源','状态','允许误差','通道','灰格','比值下限','比值上限','交集下限','交集上限','是否冲突','全部可读']);
    [report.gray.checks,report.gray.loose].forEach((channels,d)=>channels.forEach(c=>{
      for(const a of (c.intervals.length?c.intervals:[{}]))rows.push([tag,report.gray.state,d+1,c.channel,a.id,a.lo,a.hi,c.lo,c.hi,+c.conflict,+c.valid]);
    }));
  }
  const cell=x=>{
    if(typeof x==='number')return String(+x.toPrecision(12));
    const s=String(x??'');
    return '"'+(/^\s*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';
  };
  return '\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
}
const api={version,format:fmt,names,parse,run,toCSV,readGray};
if(node)module.exports=api;else g.SpectralDesk=api;
})(globalThis);
