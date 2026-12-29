// Pose detection is the learned component. This file uses explicit editing
// heuristics and never infers agreement, valence, consent, or speaker identity.
const {abs,min,max,sqrt,hypot}=Math;
const clamp=(x,lo,hi)=>max(lo,min(hi,x));
export const SPACING=2400;
export function spread(options,limit=5){
  const picked=[];
  for(const item of [...options].sort((a,b)=>b.score-a.score||a.t-b.t||Number(a.side==='R')-Number(b.side==='R'))){
    if(picked.every(p=>abs(p.t-item.t)>=SPACING))picked.push(item);
    if(picked.length===limit)break;
  }
  return picked;
}
const range=a=>max(...a)-min(...a);
function smoothed(rows,side){
  return rows.map((row,i)=>{
    const f=row[side];
    if(!f)return null;
    const a=rows[i-1]?.[side],b=rows[i+1]?.[side];
    if(!a||!b)return f;
    const p={...f};
    for(const k of ['x','y','eye','pitch','yaw','roll','h']){
      p[k]=.7*f[k]+.15*(a[k]+b[k]);
    }
    return p;
  });
}

function turns(rows,side){
  const faces=smoothed(rows,side), out=[];
  for(let i=1;i<rows.length-1;i++){
    const peak=faces[i],t=rows[i].t;
    if(!peak||!faces[i-1]||!faces[i+1]||abs(peak.yaw)>66)continue;
    if(peak.y<faces[i-1].y||peak.y<faces[i+1].y)continue;
    let best;
    for(let j=i-1;j>=0&&j>=i-5;j--){
      const lo=faces[j],before=t-rows[j].t;
      if(!lo||before>700)break;
      for(let k=i+1;k<rows.length&&k<=i+5;k++){
        const hi=faces[k],after=rows[k].t-t;
        if(!hi||after>700)break;
        const h=(peak.h+lo.h+hi.h)/3;
        const drop=(peak.y-max(lo.y,hi.y))/h;
        const tilt=peak.pitch-max(lo.pitch,hi.pitch);
        const eyes=(peak.eye-max(lo.eye,hi.eye))/h;
        if(drop<.024||tilt<1.25||eyes<.008)continue;
        const across=range([peak.x,lo.x,hi.x])/h;
        const yaw=range([peak.yaw,lo.yaw,hi.yaw]);
        const roll=range([peak.roll,lo.roll,hi.roll]);
        const zoom=range([peak.h,lo.h,hi.h])/h;
        const back=abs(hi.y-lo.y)/h;
        if(yaw>21||zoom>.19||across>.2||drop>.3||tilt>30)continue;
        // Prioritise a quick reversal in place. A long look down at notes
        // or a large camera jump is unlikely to make a clean insert.
        const signal=sqrt(min(drop/.092,1.25)*min(tilt/9,1.25));
        const drift=hypot(max(0,across-.015)/.07,yaw/12,roll/10,zoom/.13,back/.085);
        const timePenalty=max(0,before+after-720)/550 + abs(after-before)/1200;
        const score=signal/(1+.44*drift+.4*timePenalty);
        if(!best||score>best.score){
          best={t,side,score,before,after,tilt,drop};
        }
      }
    }
    if(best&&best.score>=.165)out.push(best);
  }
  const peaks=out.map(p=>{
    const near=out.filter(b=>abs(b.t-p.t)<=1050&&abs(b.t-p.t)>=240&&b.score>.18);
    const bonus=near.length?1+min(.55,max(...near.map(x=>x.score))):1;
    return {...p,score:p.score*bonus,repeat:near.length>0};
  });
  return peaks;
}

export function rank(rows,duration){
  const limit=clamp(Math.ceil(duration/12000),5,45);
  const options=['L','R'].flatMap(side=>turns(rows,side));
  const items=spread(options,limit).map((p,i)=>({
    id:'p'+i,side:p.side,t:p.t,
    from:max(0,p.t-max(490,p.before+150)),
    to:min(duration,p.t+max(p.repeat?900:660,p.after+150)),
    repeat:p.repeat,tilt:Math.round(p.tilt*10)/10,drop:Math.round(p.drop*1000)/10
  }));
  const cover={};
  for(const side of ['L','R']){
    const found=rows.filter(r=>r[side]);
    cover[side]=rows.length?found.length/rows.length:0;
  }
  return {items,cover};
}

