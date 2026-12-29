/* Load only the published CIE 1931 2° table. Input bytes are always treated as data. */
(function (global) {
  'use strict';
  const isNode = typeof module !== 'undefined';
  const filename = 'CIE_xyz_1931_2deg.csv';
  const url = 'https://files.cie.co.at/Publications-datasets/' + filename;
  const sha256 = 'fa663e3535a7e0763a745993a1f0a192eb0275ac46ad2d1befd7626841e713c1';
  const missing = '需要 CIE 标准表。CIE table required. Run node scripts/prepare.cjs --download or import the official CSV.';
  const invalid = 'CIE 文件校验失败。SHA-256 mismatch. Use the original CSV, including its line endings.';
  let rows;
  function parse(bytes, hash) {
    if (hash !== sha256) throw Error(invalid);
    const text = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
    const table = text.trim().split(/\r?\n/).map(row => row.split(',').map(Number));
    if (table.length !== 471 || table.some((r, i) =>
      r[0] !== 360 + i || r.length !== 4 || !r.every(Number.isFinite))) throw Error(invalid);
    return Object.freeze(table.map(r => Object.freeze(r.slice(1))));
  }
  function get() {
    if (!rows && isNode) {
      const fs = require('node:fs');
      const file = require('node:path').join(__dirname, filename);
      if (!fs.existsSync(file)) throw Error(missing);
      if (!fs.statSync(file).isFile() || fs.statSync(file).size > 131072) throw Error(invalid);
      rows = validate(fs.readFileSync(file));
    }
    if (!rows) throw Error(missing);
    return rows;
  }
  function validate(bytes) {
    return parse(bytes, require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
  }
  async function load(bytes) {
    if (!global.crypto?.subtle) throw Error('请使用支持本地 SHA-256 校验的浏览器。Use a browser with Web Crypto.');
    const digest = await global.crypto.subtle.digest('SHA-256', bytes);
    const hash = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
    rows = parse(bytes, hash);
    return true;
  }
  if (isNode) module.exports = {filename, url, sha256, get, validate};
  else global.CIEObserver = Object.freeze({filename, load, get, ready:() => !!rows});
})(globalThis);
