'use strict';
const fs = require('node:fs'), path = require('node:path');
const Notes = require('./notes.js');

function readText(file,max = 4 * 1024 * 1024) {
  const info=fs.lstatSync(file);
  if (!info.isFile() || info.isSymbolicLink() || info.size > max)
    throw Error('需要大小合适的普通文件。不能读目录或符号链接。');
  const text=new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(file));
  if (text.includes('\0')) throw Error('正文包含空字符。请另存为 UTF-8 文本。');
  return text;
}

function load(root) {
  root=path.resolve(root);
  const info=fs.lstatSync(root);
  if (!info.isDirectory() || info.isSymbolicLink()) throw Error('请指定普通的 Markdown 目录。');
  const notes=[],skipped=[];
  let bytes=0,lines=0,entries=0;
  function visit(folder) {
    const children=fs.readdirSync(folder,{withFileTypes:true});
    children.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
    for (const child of children) {
      if (++entries>50000) throw Error('文件太多，请指定较小的目录。');
      const full=path.join(folder,child.name);
      const relative=path.relative(root,full).split(path.sep).join('/');
      if (child.name.startsWith('.') || child.isSymbolicLink()) {
        skipped.push({path:relative,reason:'hidden-or-symlink'});continue;
      }
      if (child.isDirectory()) {visit(full);continue;}
      if (!child.isFile() || !/\.md$/i.test(child.name)) continue;
      const stat=fs.lstatSync(full);
      let value;
      try {value=readText(full,1024*1024);}
      catch {skipped.push({path:relative,reason:'size-encoding-or-unreadable'});continue;}
      bytes+=stat.size;
      lines+=1+(value.match(/\r\n?|\n/g)||[]).length;
      if (notes.length>=6000 || bytes>48*1024*1024 || lines>650000)
        throw Error('请缩小目录。上限 6000 篇、48 MiB、65 万行。');
      notes.push({path:relative,text:value,mtime:stat.mtimeMs});
    }
  }
  visit(root);
  if (!notes.length) throw Error('没有可读取的 UTF-8 .md 文件。');
  return {db:Notes.index(notes),skipped,root};
}

// Deliberately not a general YAML parser. Accept one plain, top-level, short ID.
// Never infer that two notes sharing a field are safe to delete or merge.
function matchField(db,key) {
  if (typeof key!=='string' || !/^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(key))
    throw Error('--pair-key 需要一个简单字段名，例如 conversation_id。');
  const buckets=new Map(),unreadable=[];
  let absent=0;
  const field=new RegExp('^'+key+'[ \\t]*:(.*)$');
  const id=/^(["']?)([\p{L}\p{N}_./:-]{1,200})\1$/u;
  for (const doc of db.docs) {
    if (doc.rows[0].replace(/^\uFEFF/,'').trim()!=='---') {absent++;continue;}
    const end=doc.rows.slice(1,201).findIndex(s=>/^(?:---|\.\.\.)[ \t]*$/.test(s));
    if (end<0) {unreadable.push(doc.path);continue;}
    const matches=doc.rows.slice(1,end+1).map(line=>field.exec(line)).filter(Boolean);
    if (!matches.length) {absent++;continue;}
    const found=matches.length===1 && id.exec(matches[0][1].trim());
    if (!found || /^(?:true|false|null)$/i.test(found[2])) {unreadable.push(doc.path);continue;}
    const value=found[2];
    if (!buckets.has(value)) buckets.set(value,[]);
    buckets.get(value).push(doc);
  }
  const pairs=[],withheld=[];
  let singletons=0;
  const only=(a,b)=>{
    const addresses=new Set(b.fileMentions.map(m=>m.address));
    return [...new Set(a.fileMentions.map(m=>m.address).filter(x=>!addresses.has(x)))];
  };
  for (const docs of buckets.values()) {
    if (docs.length===1) {singletons++;continue;}
    if (docs.length!==2 || Notes.dir(docs[0].path)!==Notes.dir(docs[1].path)) {
      withheld.push({paths:docs.map(d=>d.path),reason:docs.length!==2?'not-two':'different-folders'});
      continue;
    }
    const [a,b]=docs;
    pairs.push({paths:[a.path,b.path],wikiOnlyBySide:[only(a,b),only(b,a)]});
  }
  return {key,absent,unreadable,singletons,withheld,pairs};
}

function scan(root,pairKey) {
  const {db,skipped}=load(root);
  return {schema:'note-mender/scan/1',files:db.docs.length,skipped,
    ...(pairKey===undefined?{}:{fieldPairs:matchField(db,pairKey)}),
    groups:Notes.clusters(db).map((g,i)=>({
      group:i+1,paths:g.ids.map(j=>db.docs[j].path),reason:g.reasons
    })),
    ambiguousCount:db.ambiguous.length,
    ambiguousExamples:db.ambiguous.slice(0,50).map(l=>({source:db.docs[l.source].path,line:l.n,reference:l.raw}))
  };
}

function compare(oldFile,newFile,root) {
  const a=path.resolve(oldFile),b=path.resolve(newFile);
  if (a===b || fs.realpathSync(a)===fs.realpathSync(b))throw Error('需要两份不同的文件。');
  let db,indices,skipped=[];
  if (root) {
    const vault=load(root);
    db=vault.db;skipped=vault.skipped;
    indices=[a,b].map(file=>db.docs.findIndex(d=>path.resolve(vault.root,d.path)===file));
    if (indices.includes(-1)) throw Error('两份文档都应是该目录中成功读入的 .md 文件。');
  } else {
    const same=path.dirname(a)===path.dirname(b);
    db=Notes.index([a,b].map((file,i)=>({
      path:(same?'':i?'current/':'previous/')+path.basename(file),text:readText(file)
    })));
    indices=[0,1];
  }
  const [previous,current]=indices.map(i=>db.docs[i]);
  const r=Notes.simulate(db,indices,new Set([indices[1]]));
  const which=i=>db.docs[i].path;
  const preview={
    schema:'note-mender/review/1',scope:root?'provided-directory':'pair-only',skipped,
    compare:{old:previous.path,keeping:current.path},
    oldOnlyLines:r.missing.length,
    examples:r.missing.slice(0,100).map(m=>({line:m.n,text:m.line.slice(0,220),repeat:m.repeated})),
    inbound:r.inbound.map(l=>({file:which(l.source),line:l.n,link:l.raw})),
    ambiguous:r.unknown.map(l=>({file:which(l.source),line:l.n,link:l.raw})),
    beyond:r.outside.map(l=>({file:which(l.source),line:l.n,link:l.raw})),
    structure:r.structure.map(l=>l.label),
    wikiAttachments:r.attachments.map(({address,from,to,possible})=>({address,oldLines:from,newLines:to,otherSyntax:possible})),
    changedLinks:r.context.map(c=>({link:c.raw,from:c.path,to:c.other.path,line:c.n,
      comparison:root?c.comparison:'unverified',section:root?c.section:undefined}))
  };
  return {old:previous.text,now:current.text,preview};
}
module.exports={readText,load,scan,compare};
