/* Keep picture timing separate from captions, speaking roles and reusable lessons. */
export function schedulePictures(film,shots,changes=new Map()){
  const result=[];
  function add(start,shot){
    if(result.at(-1)?.shot===shot)return;
    result.push({start,shot});
  }
  if(shots.length!==film.lines.length)throw Error('字幕与镜头数量不同。');
  film.lines.forEach((r,i)=>{
    const cut=changes.get(i);
    const start=i===0?0:r.start;
    if(!cut){add(start,shots[i]);return}
    if(!Number.isInteger(cut.at)||cut.at<=r.start||cut.at>=r.end||![cut.from,cut.to].every(s=>['L','R','W'].includes(s)))throw Error('请在这一句中间选切点。');
    if(start<r.start)add(start,shots[i]);
    add(r.start,cut.from);
    add(cut.at,cut.to);
  });
  return result;
}
export function pictureList(film,track){
  const clips=track.map((p,i)=>({start_ms:p.start,end_ms:track[i+1]?.start??film.duration,shot:p.shot}));
  return {format:'bieqie.cuts.v1',duration_ms:film.duration,canvas:[1280,720],clips,
    frame:film.framing||{L:{w:.56,x:0,y:.394},R:{w:.56,x:0,y:.394}}};
}
