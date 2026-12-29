(function(G){
'use strict';
const node=typeof module==='object'&&module.exports;
const setup=node?require('./office-runtime.js'):G.OfficeSetup;
// The exporter library uses General in the underlying sheet and leaves an apostrophe
// in its table range. Correct our generated package only, never an uploaded document.
async function fixGeneratedBook(bytes,fmt){
 const {JSZip}=await setup.input();
 const pkg=await JSZip.loadAsync(bytes);
 const key=Object.keys(pkg.files).find(k=>/^ppt\/embeddings\/[^/]+\.xlsx$/.test(k));
 if(!key)throw Error('未能生成可编辑的内嵌表。');
 const wb=await JSZip.loadAsync(await pkg.file(key).async('uint8array'));
 for(const doc of [pkg,wb]){
   const metadata=doc.file('docProps/core.xml');
   if(!metadata)continue;
   const xml=(await metadata.async('string')).replace(/(<(?:dc:creator|cp:lastModifiedBy)\b[^>]*>)[^<]*/g,'$1');
   doc.file('docProps/core.xml',xml);
 }
 const style='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
  '<numFmts count="1"><numFmt numFmtId="164" formatCode="'+fmt+'"/></numFmts>'+
  '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>'+
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'+
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'+
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
  '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'+
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/></styleSheet>';
 wb.file('xl/styles.xml',style);
 const sheet='xl/worksheets/sheet1.xml',tbl='xl/tables/table1.xml';
 const content=(await wb.file(sheet).async('string')).replace('<sheetData>','<cols><col min="1" max="3" width="21" customWidth="1"/></cols><sheetData>')
   .replace(/<c r="([BC]\d+)"><v>/g,'<c r="$1" s="1"><v>');
 wb.file(sheet,content);
 if(wb.file(tbl))wb.file(tbl,(await wb.file(tbl).async('string')).replace(/ref="(A1:C[0-9]+)'"/,'ref="$1"'));
 pkg.file(key,await wb.generateAsync({type:'uint8array',compression:'DEFLATE'}));
 return pkg.generateAsync({type:'arraybuffer',compression:'DEFLATE'});
}
if(node)module.exports=fixGeneratedBook;else G.fixGeneratedBook=fixGeneratedBook;
})(globalThis);
