#!/usr/bin/env node
'use strict';
// Explicit setup only. No dependency installer, user inputs, cookies or redirects.
const fs = require('node:fs');
const path = require('node:path');
const CIE = require('../reference/observer.js');
const root = path.resolve(__dirname, '..');
const csv = path.join(root, 'reference', CIE.filename);
const page = path.join(root, 'ready.html');
const max = 131072;
const usage = 'node scripts/prepare.cjs --download | --from <original.csv> | --check';
function local(file, limit = max) {
  const meta = fs.lstatSync(file);
  if (!meta.isFile() || meta.size > limit) throw Error('Expected a small regular file.');
  return fs.readFileSync(file);
}
async function download() {
  console.log('Reading ' + CIE.url);
  const response = await fetch(CIE.url, {
    redirect:'error', credentials:'omit', signal:AbortSignal.timeout(25000)
  });
  if (!response.ok) throw Error('CIE HTTP ' + response.status);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > max) throw Error('CIE response exceeded the size limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function launchPage(bytes) {
  const template = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const tag = '<!-- local-observer -->';
  if (!template.includes(tag)) throw Error('The HTML template is missing its data slot.');
  const embedded = [
    '<!-- CIE 2019. CIE 1931 2 degree standard observer. Original CSV encoded as Base64.',
    'https://doi.org/10.25039/CIE.DS.xvudnb9b | https://creativecommons.org/licenses/by-sa/4.0/',
    'Attribution and terms: reference/NOTICE.md. The CSV is separate from the MIT code. -->',
    '<script id="local-observer" type="application/octet-stream">' + bytes.toString('base64') + '</script>'
  ].join('\n');
  return Buffer.from(template.replace(tag, embedded));
}
async function main(args) {
  const [option, file] = args;
  if (option === '--help') return console.log(usage);
  if (!(args.length === 1 && ['--check','--download'].includes(option)) &&
      !(option === '--from' && args.length === 2)) throw Error(usage);
  if (option === '--check' && !fs.existsSync(csv)) throw Error('Setup required. ' + usage);
  const bytes = option === '--from' ? local(file) :
    fs.existsSync(csv) ? local(csv) : await download();
  const table = CIE.validate(bytes);
  const outputs = [[csv, bytes], [page, launchPage(bytes)]];
  // Check both destinations before creating either. Never replace an unknown file.
  for (const [dest, data] of outputs) {
    if (fs.existsSync(dest)) {
      if (!local(dest).equals(data)) throw Error('Existing ' + path.basename(dest) +
        ' differs. Check its contents and move it aside before retrying.');
    } else if (option === '--check') throw Error('Missing ' + path.basename(dest));
  }
  for (const [dest, data] of outputs) {
    if (!fs.existsSync(dest)) fs.writeFileSync(dest, data, {flag:'wx', mode:0o600});
  }
  console.log('CIE 1931 2° | ' + table.length + ' rows | SHA-256 ' + CIE.sha256);
  console.log('CIE 2019 | CC BY-SA 4.0 | reference/NOTICE.md');
  console.log('Ready. Open ready.html or use the CLI. Keep both local outputs out of the source tree when sharing.');
}
main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  if (process.argv[2] === '--download') {
    console.error('Offline alternative: node scripts/prepare.cjs --from ' + CIE.filename);
    console.error('Original file: ' + CIE.url);
  }
  process.exitCode = 2;
});
