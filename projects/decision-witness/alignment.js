'use strict'
// The caller passes the heading text span and the numeric spans in a column.
function checkTextAlignment(title, values, tolerance = 1) {
  if (!title || !values.length) throw new Error('请提供标题和至少一个数值')
  const box = node => {
    const range=node.ownerDocument.createRange()
    range.selectNodeContents(node)
    const lines=[...range.getClientRects()].filter(r=>r.width>0 && r.height>0)
    if (lines.length!==1) throw new Error('需要已显示的单行文字')
    return lines[0]
  }
  const h=box(title), cells=Array.from(values,box), edges=cells.map(v=>v.right)
  const left=Math.min(...cells.map(v=>v.left)), right=Math.max(...edges)
  const central=(h.left+h.right)/2, numbers=(left+right)/2
  const headingError=Math.abs(central-numbers), rightError=right-Math.min(...edges)
  return {central,numbers,headingError,rightError,ok: Math.max(headingError,rightError)<=tolerance}
}
if (typeof module==='object') module.exports={checkTextAlignment}
