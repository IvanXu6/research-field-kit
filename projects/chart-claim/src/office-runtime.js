/* Office support is opt-in. Read exact project-local paths, never user-provided script paths. */
(function (G) {
'use strict';
const node = typeof module === 'object' && module.exports;
const setup = 'Office 支持尚未就绪。请在 chart-claim 目录运行 npm run setup，再重试。也可直接粘贴表格或打开 CSV。 / Run npm run setup for Office support.';
const browserFiles = {
  JSZip: './node_modules/jszip/dist/jszip.min.js',
  PptxGenJS: './node_modules/pptxgenjs/dist/pptxgen.min.js'
};
const loaded = new Map();
function localBrowserLibrary(key) {
  if (loaded.has(key)) return loaded.get(key);
  const job = new Promise((resolve,reject) => {
    const script = document.createElement('script');
    script.src = browserFiles[key];
    script.onload = () => typeof G[key] === 'function' ? resolve(G[key]) : reject(Error(setup));
    script.onerror = () => reject(Error(setup));
    document.head.appendChild(script);
  }).catch(err => { loaded.delete(key); throw err; });
  loaded.set(key,job);
  return job;
}
function localNodeLibrary(name) {
  const path = require('node:path');
  const base = path.join(__dirname,'..','node_modules',name);
  const expected = require('../package.json').dependencies[name];
  try {
    if (expected && require(path.join(base,'package.json')).version === expected) return require(base);
  } catch { /* convert dependency failures into a stable user-facing error */ }
  throw Object.assign(Error(setup), {code:'OFFICE_SETUP'});
}
async function input() {
  if (node) return {JSZip:localNodeLibrary('jszip'),Parser:localNodeLibrary('@xmldom/xmldom').DOMParser};
  return {JSZip:await localBrowserLibrary('JSZip'),Parser:G.DOMParser};
}
async function writer() {
  await input();
  return node ? localNodeLibrary('pptxgenjs') : localBrowserLibrary('PptxGenJS');
}
if (node) module.exports = {input,writer};
else G.OfficeSetup = {input,writer};
})(globalThis);

