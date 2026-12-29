/* Optional topic classifier. Fit once per page using only the synthetic examples.
   No training data is taken from a user's text, response or list. */
(function(root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports=factory(require('./prototypes.json'));
  else root.LocalHead=factory(root.OneCheckSamples);
})(globalThis,function(examples) {
  'use strict';
  const labels=Object.keys(examples);
  const rows=labels.flatMap((label,k)=>examples[label].map(text=>({k,text})));
  const head={examples,labels,lambda:0.33,prepare};
  let pending=null;

  function dot(a,b) {
    let value=0;
    for(let j=0;j<a.length;j++) value+=a[j]*b[j];
    return value;
  }
  function fit(vectors) {
    const n=rows.length,d=512;
    if(vectors.length!==n || vectors.some(v=>v.length!==d)) throw Error('Unexpected embedding dimensions');
    const mean=new Float64Array(d);
    for(const v of vectors) for(let j=0;j<d;j++) mean[j]+=v[j]/n;
    const x=vectors.map(v=>{
      const row=Float64Array.from(v,(value,j)=>value-mean[j]);
      const norm=Math.sqrt(dot(row,row));
      if(!Number.isFinite(norm)||norm<1e-8) throw Error('Degenerate training vector');
      for(let j=0;j<d;j++) row[j]/=norm;
      return row;
    });

    // Ridge regression in sample space. Factor X X' + lambda I once.
    const L=Array.from({length:n},()=>new Float64Array(n));
    for(let i=0;i<n;i++) for(let j=0;j<=i;j++) {
      let value=dot(x[i],x[j])+(i===j?head.lambda:0);
      for(let t=0;t<j;t++) value-=L[i][t]*L[j][t];
      L[i][j]=i===j?Math.sqrt(value):value/L[j][j];
    }
    const coef=labels.map((_,k)=>{
      const a=new Float64Array(n);
      for(let i=0;i<n;i++) {
        let y=Number(rows[i].k===k);
        for(let j=0;j<i;j++) y-=L[i][j]*a[j];
        a[i]=y/L[i][i];
      }
      for(let i=n-1;i>=0;i--) {
        let y=a[i];
        for(let j=i+1;j<n;j++) y-=L[j][i]*a[j];
        a[i]=y/L[i][i];
      }
      const w=new Float64Array(d);
      for(let i=0;i<n;i++) for(let j=0;j<d;j++) w[j]+=x[i][j]*a[i];
      return w;
    });
    Object.assign(head,{mean,coef});
  }
  function prepare(embed) {
    if(head.coef) return Promise.resolve();
    if(!pending) pending=(async()=>{
      const vectors=[];
      for(let i=0;i<rows.length;i+=24) {
        vectors.push(...await embed(rows.slice(i,i+24).map(r=>r.text)));
      }
      fit(vectors);
    })().finally(()=>{pending=null;});
    return pending;
  }
  return head;
});
