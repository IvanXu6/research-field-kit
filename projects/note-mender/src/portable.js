/* All File and Blob handling stays inside this tab. No path is opened by name. */
(function(root){
'use strict';
const F=typeof module==='object'&&module.exports?require('./locate.js'):root.Figure;
const supported=/\.(?:png|jpe?g|webp|gif|bmp|avif)$/i;
const MAX_IMAGE=20*1024*1024, MAX_EXPORT=80*1024*1024;
function cleanName(s,fallback='笔记'){
  const stem=String(s||'').normalize('NFC').replace(/\.[^./\\]+$/,'').replace(/[^\p{L}\p{N}._-]+/gu,'-').replace(/^[.\-]+|[.\-]+$/g,'');
  return Array.from(stem).slice(0,58).join('')||fallback;
}
async function readText(file){
  if(!file||!/\.(md|markdown|txt)$/i.test(file.name))throw Error('请选择 .md、.markdown 或 .txt 文件。');
  if(file.size>4*1024*1024)throw Error('文件超过 4 MB。请选出需要修复的章节。');
  const bytes=await file.arrayBuffer();
  let raw;
  try{raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);}catch{throw Error('请先把文稿另存为 UTF-8 编码。');}
  if(!raw.trim()||raw.includes('\0'))throw Error('读不到可用的文字，请检查文件。');
  return {name:file.name,raw};
}
function formatOf(a){
  const sig=(i,s)=>String.fromCharCode(...a.slice(i,i+s.length))===s;
  if(a[0]===137&&sig(1,'PNG')&&a[4]===13&&a[5]===10&&a[6]===26&&a[7]===10)return 'png';
  if(a[0]===255&&a[1]===216&&a[2]===255)return 'jpg';
  if(sig(0,'GIF87a')||sig(0,'GIF89a'))return 'gif';
  if(sig(0,'RIFF')&&sig(8,'WEBP'))return 'webp';
  if(sig(0,'BM'))return 'bmp';
  if(sig(4,'ftyp')&&(sig(8,'avif')||sig(8,'avis')))return 'avif';
  return '';
}
async function readImage(file){
  if(!file||!supported.test(file.name))throw Error('请选 PNG、JPG、WebP、GIF、AVIF 或 BMP。SVG 可以只改链接。');
  if(file.size>MAX_IMAGE)throw Error('单张图片请控制在 20 MB 以内。');
  const bytes=new Uint8Array(await file.arrayBuffer());
  const ext=formatOf(bytes);
  if(!ext)throw Error('图片格式与文件名不符，请重新导出这张图。');
  const type='image/'+(ext==='jpg'?'jpeg':ext);
  const blob=new Blob([bytes],{type}),url=URL.createObjectURL(blob);
  try{
    const im=new Image();im.src=url;await im.decode();
    if(im.naturalHeight*im.naturalWidth>44000000)throw Error('Too large');
    return {bytes,url,ext,width:im.naturalWidth,height:im.naturalHeight,name:file.name};
  }catch{URL.revokeObjectURL(url);throw Error('这张图打不开，或超过 4400 万像素。请换一张。');}
}
function identical(x,y){
  if(!x||!y||x.bytes.length!==y.bytes.length)return false;
  for(let i=0;i<x.bytes.length;i++)if(x.bytes[i]!==y.bytes[i])return false;
  return true;
}
function link(ref,path){
  const raw=F.rewrite(ref,path);
  if(ref.syntax==='wiki'||path===ref.path)return raw;
  const readable=ref.head+path.replace(/[\s()'!%\\]/gu,c=>encodeURIComponent(c).replace(/[()'!]/g,a=>'%'+a.charCodeAt(0).toString(16)))+ref.tail;
  return F.recognize(readable)?.path===path?readable:raw;
}
function bundlePath(doc,asset,index){
  const suffix=String(index+1).padStart(2,'0')+'-'+cleanName(asset.name,'插图')+'.'+asset.ext;
  let folder='figures-restored',next=2;
  const lower=doc.raw.toLowerCase();
  while(lower.includes(folder.toLowerCase()+'/'))folder='figures-restored-'+next++;
  return folder+'/'+suffix;
}
function originalLine(doc,q){
  return doc.raw.slice(q.at,q.end);
}
function verified(doc,patches){
  if(!patches.length)throw Error('先确认一处要补的图。');
  const raw=F.apply(doc,patches),parsed=F.parse(raw);
  const expected=new Map();
  for(const f of doc.refs)expected.set(f.path,(expected.get(f.path)||0)+1);
  let bytes=0;
  const files=new Set();
  for(const p of patches){
    const ref=F.recognize(p.tag);
    if(!ref)throw Error('有一条图片路径写错了。');
    if(p.end>p.at){
      const before=F.recognize(originalLine(doc,p));
      if(!before)throw Error('要更换的那一行已变化。');
      expected.set(before.path,(expected.get(before.path)||0)-1);
    }
    expected.set(ref.path,(expected.get(ref.path)||0)+1);
    if(p.asset){
      if(!/^figures-restored(?:-\d+)?\/\d+-[\p{L}\p{N}_.-]+\.[a-z]+$/u.test(ref.path))throw Error('打包路径无效。');
      if(files.has(ref.path))throw Error('两张图会使用同一个名字，请重选。');
      files.add(ref.path);
      bytes+=p.asset.bytes.length;
    }
  }
  if(bytes>MAX_EXPORT)throw Error('这次选择的图片超过 80 MB，请分批保存。');
  const actual=new Map();
  for(const f of parsed.refs)actual.set(f.path,(actual.get(f.path)||0)+1);
  for(const path of new Set([...actual.keys(),...expected.keys()])){
    if((expected.get(path)||0)!==(actual.get(path)||0))throw Error('放在这里会改变 Markdown 的结构。请换到完整段落之间。');
  }
  return raw;
}
function output(doc,patches,newName,blockedNames=[]){
  const raw=verified(doc,patches), assets=patches.filter(p=>p.asset);
  const utf8=new TextEncoder().encode(raw);
  const stem=cleanName(newName)+'-补图副本';
  let name=stem+'.md',k=2;
  const names=new Set(blockedNames.map(s=>String(s).toLowerCase()));
  while(names.has(name.toLowerCase()))name=stem+'-'+(k++)+'.md';
  if(!assets.length)return {name,blob:new Blob([utf8],{type:'text/markdown;charset=utf-8'}),raw,entries:[name]};
  const files=Object.create(null);files[name]=utf8;
  for(const p of assets)files[F.recognize(p.tag).path]=p.asset.bytes;
  const zip=typeof module==='object'&&module.exports?require('./zip.js'):root.LocalZip;
  const compressed=zip.store(files);
  return {name:name.slice(0,-3)+'.zip',blob:new Blob([compressed],{type:'application/zip'}),raw,entries:Object.keys(files)};
}
function download(out){
  const link=document.createElement('a'),url=URL.createObjectURL(out.blob);
  link.href=url;link.download=out.name;link.hidden=true;document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),45000);
}
const api={readText,readImage,identical,link,bundlePath,verified,output,download,cleanName,formatOf};
if(typeof module==='object'&&module.exports)module.exports=api;else root.Portable=api;
})(globalThis);
