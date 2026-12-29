'use strict';
const PaperCross=(function(G,draft){
  function field(x,a,b,label) {
    if(!Number.isFinite(x)||x<a||x>b)throw Error(label+' 应在 '+a+' 到 '+b+' 之间。');
    return x;
  }
  function text(x,n,label) {
    if(typeof x!=='string'||!x.trim()||[...x].length>n||!x.isWellFormed()||
       /[\u0000-\u001f\u007f-\u009f\ufffe\uffff]/u.test(x))throw Error(label+' 需为 1 到 '+n+' 个可打印字符。');
    return x.trim();
  }
  function check(data){
    if(!data||!Array.isArray(data.pieces)||data.pieces.length!==2)throw Error('请提供两片轮廓。');
    const height=field(data.height,60,92,'纸片高度');
    const slot=data.slot===0?0:field(data.slot,.25,2,'缝宽（只剪一刀填 0）');
    if(Math.abs(Math.round(height*10)-height*10)>1e-7||Math.abs(Math.round(slot*100)-slot*100)>1e-7)
      throw Error('高度最多 1 位小数，缝宽最多 2 位小数。');
    if(typeof data.grid!=='boolean')throw Error('grid 需为 true 或 false。');
    const pieces=data.pieces.map((part,k)=>{
      const label=k?'B 片':'A 片';
      const name=text(part?.name,6,label+'名称');
      const rows=part.profile;
      if(!Array.isArray(rows)||rows.length<2||rows.length>40)throw Error(label+'需要 2 到 40 个高度。');
      const profile=[];
      rows.forEach((r,j)=>{
        const tag=label+'第 '+(j+1)+' 行';
        if(!Array.isArray(r)||r.length!==3)throw Error(tag+' 应为 [从顶向下百分比, 左宽, 右宽]。');
        const level=field(r[0],0,100,tag+'高度');
        if((j===0&&level!==0)||(j===rows.length-1&&level!==100))
          throw Error(label+'从 0 起，到 100 止。');
        if(j&&level-profile[j-1][0]<1-1e-9)throw Error(label+'高度应依次增加，相邻至少差 1%。');
        const left=field(r[1],4,73,tag+'左边到中心的毫米数');
        const right=field(r[2],4,73,tag+'右边到中心的毫米数');
        profile.push([level,left,right]);
      });
      return {name,profile};
    });
    return {title:text(data.title,16,'标题'),height,slot,grid:data.grid,pieces};
  }
  function piece(rows,H,r,k) {
    const left=rows.map(([y,a])=>[-a,H*(1-y/100)]);
    const right=rows.map(([y,,b])=>[b,H*(1-y/100)]).reverse();
    const bottom=r>0&&k===0?[[-r,0],[-r,H/2],[r,H/2],[r,0]]:[];
    const top=r>0&&k===1?[[r,H],[r,H/2],[-r,H/2],[-r,H]]:[];
    return left.concat(bottom,right,top);
  }
  function design(input){
    const spec=check(input),H=spec.height,t=spec.slot;
    const cuts=spec.pieces.map((p,k)=>piece(p.profile,H,t/2,k));
    const {center,margin}=G.support({cuts,t});
    if(!Number.isFinite(margin)||center.some(v=>!Number.isFinite(v)))throw Error('无法估算支撑范围。');
    const size=cuts.map(p=>{
      const {left,right}=G.bounds(p);
      return {widthMm:right-left,heightMm:H,areaMm2:G.area(p)};
    });
    return {spec,cuts,margin,center,size,slitLength:H/2};
  }
  function svg(input){return draft.render(design(input));}
  function summary(input){
    const x=design(input);
    return {paperMm:[210,297],pieces:x.size,slotWidthMm:x.spec.slot,
      slitLengthMm:x.slitLength,calibrationMm:50,supportMarginMm:x.margin,
      advice:x.margin<3?'secure_base':'check_fit'};
  }
  return {check,design,summary,svg};
})(...(typeof module!=='undefined'?[require('./geometry.js'),require('./draft.js')]:[SheetGeometry,PaperDraw]));
if(typeof module!=='undefined')module.exports=PaperCross;
