#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {parseArgs} = require('node:util');
const stage = require('./src/stage.js');

const help = [
  '上台之前 · 字幕版',
  'node stage.cjs --goals goals.json --a first.srt [--b second.vtt] --out new-folder',
  '  --only 2   第二遍只重讲第 2 项，其他项只显示第一遍',
  '  --focus 2  优先展示第 2 项，保留所有比较',
  '  --words    兼容原版的关键词选项，字幕版始终启用',
  '  --version  打印版本',
  '字幕须为 UTF-8 的 SRT 或 VTT。输出目录须不存在。'
].join('\n');

function read(file, limit) {
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size === 0 || stat.size > limit) {
    throw Error('输入文件为空、过大或不是普通文件。');
  }
  return fs.readFileSync(file);
}
async function main() {
  const options = Object.fromEntries(['goals','a','b','out','only','focus'].map(k=>[k,{type:'string'}]));
  for (const k of ['words','help','version']) options[k] = {type:'boolean'};
  const {values:v} = parseArgs({options, strict:true, allowPositionals:false});
  if (v.version) return console.log(require('./package.json').version);
  if (v.help || process.argv.length === 2) return console.log(help);
  if (!v.goals || !v.a || !v.out || v.b === '') throw Error('需要 --goals、--a 和 --out。用 --help 查看用法。');
  const dest = path.resolve(v.out);
  if (fs.existsSync(dest)) throw Error('输出目录已存在，请换一个新目录。');
  const goals = stage.readGoals(read(v.goals, stage.GOAL_LIMIT));
  const takes = [];
  for (const file of [v.a, v.b].filter(Boolean)) {
    takes.push(await stage.readTake(file, read(file, stage.CAPTION_LIMIT)));
  }
  const report = stage.compare(goals, takes, {
    only: v.only === undefined ? null : Number(v.only),
    focus: v.focus === undefined ? null : Number(v.focus)
  });
  const files = stage.exportFiles(report, takes);
  fs.mkdirSync(path.dirname(dest), {recursive:true});
  fs.mkdirSync(dest);
  for (const [key,data] of Object.entries(files)) {
    fs.writeFileSync(path.join(dest, key), data, {encoding:'utf8', flag:'wx'});
  }
  const item = report.items[report.focus-1];
  console.log(JSON.stringify({
    focus:report.focus, a:item.a.status, b:item.b?.status??null,
    added:item.added, lost:item.lost, files:Object.keys(files)
  }));
}
main().catch(e=>{
  const message = e.code === 'ENOENT' ? '找不到输入文件，请检查路径。' : e.message;
  console.error(JSON.stringify({error:message}));
  process.exitCode = 2;
});

