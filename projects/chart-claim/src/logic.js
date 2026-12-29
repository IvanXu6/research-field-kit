/* Signed fixed-point arithmetic on the digits supplied in the chart records. No floats in comparisons. */
(function(G){
'use strict';
const TEN=Array.from({length:61},(_,n)=>10n**BigInt(n));
function decimal(value){
 if(value==null)return null;
 let s=String(value).normalize('NFKC').trim().replace(/[−–]/g,'-');
 if(!s||/^(?:n\/?a|nan|--?|\u2014|\.{2,}|null|缺失)$/i.test(s))return null;
 if(s.length>85)throw Error('数值过长，请检查这一列。');
 if(/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?%?$/.test(s))s=s.replaceAll(',','');
 const m=s.match(/^([+-]?)(\d*)(?:\.(\d*))?(?:[Ee]([+-]?\d+))?\s*(%)?$/);
 if(!m||(!m[2]&&!m[3]))throw Error('有一格无法读成数值「'+s.slice(0,22)+'」。');
 const q=(m[3]||'').length-(+m[4]||0);
 if(Math.abs(q)>28||m[2].length+Math.max(0,-q)>24)throw Error('有效位数超出范围，请换个计量单位。');
 const k=BigInt((m[2]||'0')+(m[3]||''))*TEN[Math.max(0,-q)]*(m[1]==='-'?-1n:1n);
 return {k,d:Math.max(0,q),percent:!!m[5]};
}
function done(k,d,trim=true){
 const neg=k<0n,a=String(neg?-k:k).padStart(d+1,'0');
 let s=d?a.slice(0,-d)+'.'+a.slice(-d):a;
 if(d&&trim)s=s.replace(/0+$/,'').replace(/\.$/,'');
 return (neg?'-':'')+s;
}
function rounded(k,d,places,n=1,trim=true){
 const neg=k<0n, den=TEN[d]*BigInt(n),num=(neg?-k:k)*TEN[places];
 const lo=num/den,r=num%den;
 return done((lo+(r*2n>=den?1n:0n))*(neg?-1n:1n),places,trim);
}
function canon(v,places=null,trim=true){
 const x=decimal(v);
 if(!x)return '';
 return (places===null?done(x.k,x.d):rounded(x.k,x.d,places,1,trim))+(x.percent?'%':'');
}
function percentFraction(v){
 const x=decimal(v);
 if(!x)return '';
 if(x.percent)return canon(v);
 return done(x.k*100n,x.d)+'%';
}
function calculate(rows,dir=1,strict=true,places=2){
 if(!Array.isArray(rows)||!rows.length||rows.length>10000||![1,-1].includes(dir))throw Error('需要 1 至 10,000 个可比较的条件。');
 if(!Number.isInteger(places)||places<0||places>12)throw Error('显示精度应为 0 至 12 位。');
 const input=rows.map((r,i)=>{
   try{return [decimal(r.a),decimal(r.b)]}
   catch(e){throw Error('第 '+(i+1)+' 项。'+e.message)}
 });
 const used=input.flat().filter(Boolean),pct=!!used[0]?.percent;
 if(used.some(v=>v.percent!==pct))throw Error('两列同时出现百分数和普通数。请先把它们换成相同单位。');
 let scale=0;for(const v of used)scale=Math.max(scale,v.d);
 const size=rows.length,unit=pct?'%':'',sign=BigInt(dir);
 let good=0,tie=0,bad=0,left=0n,right=0n,first=-1,worst=-1,unknown=0,hidden=0,min=null;
 const items=rows.map(({key},i)=>{
  const [a,b]=input[i].map(q=>q?q.k*TEN[scale-q.d]:null);
  const view=v=>v==null?'':done(v,scale)+unit;
  const p={i,key:String(key??i+1),a:view(a),b:view(b),sign:null,ok:null,delta:null,showA:'',showB:'',collapsed:false};
  if(a!==null)p.showA=rounded(a,scale,places,1,false)+unit;
  if(b!==null)p.showB=rounded(b,scale,places,1,false)+unit;
  if(a===null||b===null){unknown++;return p;}
  left+=a;right+=b;
  const d=(a-b)*sign;
  p.sign=d===0n?0:d>0n?1:-1;p.ok=strict?d>0n:d>=0n;
  p.delta=done(a-b,scale);p.collapsed=p.showA===p.showB&&d!==0n;
  if(p.collapsed)hidden++;
  if(d>0n)good++;else if(d===0n)tie++;else bad++;
  if(!p.ok){if(first===-1)first=i;if(min===null||d<min){worst=i;min=d;}}
  return p;
 });
 const wins=good+(strict?0:tie), failures=bad+(strict?tie:0);
 const both=t=>{
  if(wins>=t)return true;
  if(wins+unknown<t)return false;
  return null;
 };
 const div=v=>unknown?null:rounded(v,scale,places,size,false)+unit;
 const meanSign=unknown?null:(left===right?0:(left-right)*sign>0n?1:-1);
 return {size,good,tie,bad,wins,failures,unknown,first,worst,dir,strict,hidden,unit,items,places,
    meanA:div(left),meanB:div(right),meanSign,totalA:unknown?null:done(left,scale),totalB:unknown?null:done(right,scale),
    meanCollapsed:!unknown&&left!==right&&div(left)===div(right),
    all:both(size),any:both(1),most:both(Math.floor(size/2)+1),mean:unknown?null:strict?meanSign>0:meanSign>=0};
}
function evaluatePairs(signs,mode='all',same=true,parts=1,strict=true){
 if(signs.length%parts)throw Error('Unequal split');
 const size=signs.length/parts,records=[];
 const q=mode==='mean'&&!same?'all':mode;
 for(let b=0;b<parts;b++){
   const scan=calculate(signs.slice(b*size,(b+1)*size),1,strict,4);
   records.push(scan);
 }
 const state=records.some(r=>r.unknown)?null:records.every(r=>!!r[q]);
 return {state,mode:q,records};
}
const api={decimal,done,rounded,canon,percentFraction,calculate,evaluatePairs};
if(typeof module==='object'&&module.exports)module.exports=api;else G.ChartCheck=api;
})(globalThis);
