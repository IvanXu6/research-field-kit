const cards=JSON.parse(document.getElementById('data').textContent);
document.getElementById('data').remove();
const urls={};
async function unpack(key){
  const data=atob(cards[key]);delete cards[key];
  const bytes=new Uint8Array(data.length);
  for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
}
function point(id,type,value){
  return urls[id]=URL.createObjectURL(new Blob([value],{type}));
}
const destroy=()=>{for(const p of Object.values(urls))URL.revokeObjectURL(p)};
try{
  const data={sample:'video/mp4',seed:'application/json',captions:'text/plain;charset=utf-8'};
  if(cards.model)Object.assign(data,{binary:'application/wasm',glue:'text/javascript',model:'application/octet-stream',
    lic:'text/plain;charset=utf-8',notice:'text/plain;charset=utf-8',bundle:'text/javascript'});
  const parts=globalThis.portableParts={};
  await Promise.all(Object.entries(data).map(async([k,m])=>{
    const b=await(await unpack(k)).blob();
    if(['binary','glue','bundle','model'].includes(k))parts[k]=new Blob([b],{type:m});
    else point(k,m,b);
  }));
  if(parts.model){
    parts.source=new Blob([await(await unpack('wsource')).text()],{type:'text/javascript'});
    parts.detect=await(await unpack('detect')).text();
    for(const k of ['lic','notice'])document.getElementById(k).href=urls[k];
  }
  for(const k of ['source','mp4','edit','rank','ui','scan','media','main']){
    const body=(await(await unpack(k)).text()).replaceAll(/%%([a-z0-9]+)%%/g,(_,id)=>{
      if(!urls[id])throw Error('missing '+id);return urls[id]
    });
    point(k,'text/javascript;charset=utf-8',body);
  }
  globalThis.releasePortable=destroy;
  await import(urls.main);
  document.getElementById('unzip').remove();
  document.body.inert=false;
}catch(error){
  console.error('Offline viewer did not start',error);
  document.getElementById('unzip').textContent='没有打开。请用新版 Edge 或 Chrome 打开完整的 HTML 文件。';
  destroy();
}

