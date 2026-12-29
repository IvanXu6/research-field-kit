/* Narrow read-only index for ordinary, self-contained AVC (+ AAC) MP4 files.
   No external references, fragments, decryption or arbitrary track copying.
   Unsupported layouts take the browser's normal playback/recording path. */
const accept=v=>{if(!v)throw Error('请用实时录制处理这种封装。')};
const sum=a=>a.reduce((n,x)=>n+x,0);
export function readTracks(buffer,expected){
  const b=new DataView(buffer);
  const u8=i=>b.getUint8(i),u16=i=>b.getUint16(i),u32=i=>b.getUint32(i),s32=i=>b.getInt32(i);
  function wide(i){const n=u32(i)*4294967296+u32(i+4);accept(Number.isSafeInteger(n));return n}
  const key=i=>String.fromCharCode(u8(i),u8(i+1),u8(i+2),u8(i+3));
  function children(parent,skip=0){
    const boxes=[];
    let start=parent.at+skip;
    while(start+8<=parent.end){
      const type=key(start+4),len=u32(start),size=len===1?wide(start+8):len||parent.end-start;
      const at=start+(len===1?16:8),end=start+size;
      accept(end>=at&&end<=parent.end&&boxes.length<8192);
      boxes.push({type,start,at,end});start=end;
    }
    return boxes;
  }
  function one(list,name,optional=false){
    const found=list.filter(n=>n.type===name);
    accept(found.length===1||(optional&&found.length===0));return found[0];
  }
  function scale(h){const value=u32(h.at+(u8(h.at)===1?20:12));accept(value>0&&value<=1e8);return value}
  const top=children({at:0,end:b.byteLength});
  const mdat=top.filter(x=>x.type==='mdat');
  accept(mdat.length>0&&mdat.length<40&&!top.some(x=>x.type==='moof'));
  const moov=children(one(top,'moov'));
  const movieScale=scale(one(moov,'mvhd'));
  const tracks=moov.filter(x=>x.type==='trak');
  accept(tracks.length>0&&tracks.length<6);
  const result={};
  for(const tr of tracks){
    const boxes=children(tr),tk=one(boxes,'tkhd'),media=children(one(boxes,'mdia'));
    const type=key(one(media,'hdlr').at+8);
    if(type!=='vide'&&type!=='soun')continue;
    const video=type==='vide', name=video?'video':'audio';
    accept(!result[name]);
    const clock=scale(one(media,'mdhd'));
    const stbl=children(one(children(one(media,'minf')),'stbl'));
    const table=(type,optional=false)=>one(stbl,type,optional);
    const entry=children(table('stsd'),8);
    accept(entry.length===1&&entry[0].type===(video?'avc1':'mp4a'));
    const record=entry[0];
    const track={clock};
    if(video){
      const mat=tk.at+(u8(tk.at)===1?52:40);
      accept(s32(mat)===65536&&s32(mat+4)===0&&s32(mat+12)===0&&s32(mat+16)===65536);
      track.w=u16(record.at+24);track.h=u16(record.at+26);
      accept(track.w>0&&track.h>0&&track.w<=4096&&track.h<=2304);
      const avcc=one(children(record,78),'avcC');
      accept(avcc.end-avcc.at>=7&&avcc.end-avcc.at<=65536);
      const description=new Uint8Array(buffer.slice(avcc.at,avcc.end));
      const codec='avc1.'+[...description.slice(1,4)].map(n=>n.toString(16).padStart(2,'0')).join('');
      track.config={codec,description,codedWidth:track.w,codedHeight:track.h};
    }else{
      accept(u16(record.at+8)===0);
      const esds=one(children(record,28),'esds');
      accept(esds.end-esds.start<=4096);
      track.header=new Uint8Array(buffer.slice(record.at,record.at+28));
      track.esds=new Uint8Array(buffer.slice(esds.start,esds.end));
    }
    const sizes=table('stsz'),fixed=u32(sizes.at+4),count=u32(sizes.at+8);
    accept(count>0&&count<=(video?40000:120000));
    if(!fixed)accept(sizes.at+12+4*count<=sizes.end);
    function entries(box,width){
      const n=u32(box.at+4);
      accept(n<=120000&&box.at+8+n*width<=box.end);
      return Array.from({length:n},(_,i)=>box.at+8+i*width);
    }
    function times(box,offset=false){
      const result=[];
      for(const p of entries(box,8)){
        const amount=u32(p),value=offset&&u8(box.at)===1?s32(p+4):u32(p+4);
        accept(amount>0&&result.length+amount<=count&&(offset||value>0));
        for(let j=0;j<amount;j++)result.push(value);
      }
      accept(result.length===count);
      return result;
    }
    const durations=times(table('stts')),total=sum(durations);
    accept(total/clock<=610&&total<4294967296);
    const comp=table('ctts',true),offsets=comp?times(comp,true):[];
    const keys=table('stss',true);
    const sync=keys?new Set(entries(keys,4).map(p=>u32(p))):null;
    const chunks=table('stco',true)||table('co64'),chunk64=chunks.type==='co64';
    const chunkOffsets=entries(chunks,chunk64?8:4).map(p=>chunk64?wide(p):u32(p));
    const runs=entries(table('stsc'),12).map(p=>{
      accept(u32(p+8)===1);
      const n=u32(p+4);
      accept(n>=1&&n<=count);
      return {first:u32(p),n};
    });
    accept(runs.length>0&&runs[0].first===1);
    const frames=[];
    let ri=0, dts=0, bytes=0;
    for(let j=0;j<chunkOffsets.length;j++){
      if(ri+1<runs.length&&runs[ri+1].first===j+1)ri++;
      let pos=chunkOffsets[j];
      for(let k=0;k<runs[ri].n;k++){
        const i=frames.length;accept(i<count);
        const size=fixed||u32(sizes.at+12+i*4);
        bytes+=size;
        accept(bytes<=buffer.byteLength&&size>0&&mdat.some(m=>pos>=m.at&&pos+size<=m.end));
        frames.push({pos,size,key:!sync||sync.has(i+1),pts:dts+(offsets[i]||0),duration:durations[i]});
        pos+=size;dts+=durations[i];
      }
    }
    accept(frames.length===count);
    const ed=one(boxes,'edts',true);
    let trim=0,present=total/clock;
    if(ed){
      const edit=one(children(ed),'elst'), at=edit.at;
      accept(u32(at+4)===1);
      const v1=u8(at)===1;
      present=(v1?wide(at+8):u32(at+8))/movieScale;
      trim=v1?wide(at+16):s32(at+12);
      accept(trim>=0&&trim<total&&u32(at+(v1?24:16))===65536);
    }
    accept(present>0&&present<=610);
    if(video){
      const pts=frames.map(f=>f.pts).sort((a,b)=>a-b);
      accept(frames[0].key&&pts[0]===trim&&(expected==null||Math.abs(expected/1000-present)<.18)&&Math.abs(present-total/clock)<.1);
      const us=value=>Math.round((value-trim)*1e6/clock);
      for(const f of frames)f.time=us(f.pts);
      const end=Math.round(present*1e6);
      track.deltas=pts.map((p,i)=>(i+1<pts.length?us(pts[i+1]):end)-us(p));
      accept(track.deltas.every(dt=>dt>0)&&frames.length/present<=61);
    }else{
      accept(trim/clock<1&&(expected==null||Math.abs(expected/1000-present)<.3));
      track.trim=trim;track.total=total;
    }
    track.frames=frames;track.seconds=present;
    result[name]=track;
  }
  accept(result.video);
  return result;
}

