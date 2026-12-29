'use strict'
function parseRows(text) {
  if (text.length>2000000) throw Error('请把 CSV 缩小到 200 万个字符以内。')
  text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
  let row=[],rows=[],part='',quote=false,closed=false
  function flush() {row.push(part);part='';closed=false}
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(quote) {
      if(c!=='"')part+=c
      else if(text[i+1]==='"'){part+='"';i++}
      else {quote=false;closed=true}
    } else if(c===',') flush()
    else if(c==='\n'){
      if(row.length||part||closed){flush();rows.push(row);row=[]}
    } else if(c==='"'&&!part&&!closed) quote=true
    else if(c==='"'||closed)throw Error('双引号位置有误。字段内的引号需要写两次。')
    else part+=c
  }
  if(quote)throw Error('有一处双引号没有闭合。')
  if(row.length||part||closed){flush();rows.push(row)}
  return rows
}
function readPairs(text) {
  const rows=parseRows(text)
  if(JSON.stringify(rows.shift())!==JSON.stringify(['input','before','after']))throw Error('请使用表头 input,before,after。')
  if(!rows.length)throw Error('表头之后还需要至少一行数据。')
  if(rows.length>15000)throw Error('请先选出不超过 15000 行来比较。')
  const names=new Set()
  for(const [i,r] of rows.entries()){
    if(r.length!==3||!r[0])throw Error('第 '+(i+1)+' 条数据需要一个输入和两列输出。')
    if(names.has(r[0]))throw Error('第 '+(i+1)+' 条重复了之前的输入。请先拆开不同条件。')
    names.add(r[0])
  }
  return rows
}
function scriptFor(row,index,isDemo) {
  const quote=v=>JSON.stringify(v).replace(/[^\x20-\x7e]/gu,c=>'\\U'+c.codePointAt(0).toString(16).padStart(8,'0'))
  let fn=isDemo?'route':'transform', lib=isDemo?'router':'solution'
  return `from ${lib} import ${fn}\n\nvalue = ${isDemo?Number(row[0]):quote(row[0])}\nexpected = ${quote(row[index])}\nactual = ${fn}(value)\nif actual != expected:\n    raise AssertionError((value, expected, actual))\nprint("PASS")\n`
}
if(typeof module!=='undefined')module.exports={readPairs,parseRows,scriptFor}
