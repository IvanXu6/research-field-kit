/* Two-site contrast. The same FFT, background estimator and filters run in the CLI and browser. */
var ReviewDSP=(()=>{
'use strict';
const RATE=1024,N=16384,HALF=8192,A=4096,B=12288,W=64,M=128;
const K0=384,K1=6912,K=K1-K0;
const TAU=Math.PI*2, d=n=>new Float64Array(n), table=new Map();
function fft(re,im,inv=false){
    const n=re.length;
    let plan=table.get(n);
    if(!plan){
        if(n!==im.length || n&(n-1))throw Error('FFT length');
        let rev=new Int32Array(n),cs=d(n/2),sn=d(n/2);
        for(let i=1;i<n;i++)rev[i]=(rev[i>>1]>>1)|((i&1)*(n>>1));
        for(let i=0;i<n/2;i++){cs[i]=Math.cos(TAU*i/n);sn[i]=Math.sin(TAU*i/n);}
        plan={rev,cs,sn}; table.set(n,plan);
    }
    const {rev,cs,sn}=plan;
    for(let i=0;i<n;i++){
        let j=rev[i]; if(i>=j)continue;
        let x=re[i],y=im[i]; re[i]=re[j];im[i]=im[j];re[j]=x;im[j]=y;
    }
    const sign=inv?1:-1;
    for(let b=1;b<n;b*=2){
        const step=n/(b*2);
        for(let k=0;k<n;k+=b*2){
            for(let i=k,h=0;i<k+b;i++,h+=step){
                const j=i+b, co=cs[h], si=sn[h]*sign;
                const vr=co*re[j]-si*im[j], vi=co*im[j]+si*re[j], ur=re[i],ui=im[i];
                re[i]=ur+vr; im[i]=ui+vi; re[j]=ur-vr; im[j]=ui-vi;
            }
        }
    }
    // Both directions are unnormalised. All inverse sums below use this convention.
}
function posmax(a,start=0,stop=a.length){
    let ix=start;
    for(let i=start+1;i<stop;i++)if(a[i]>a[ix])ix=i;
    return ix;
}
function windowPeak(a,i,w){
    return a[posmax(a,Math.max(0,i-w),Math.min(a.length,i+w+1))];
}
function noise(x){
    const L=2048, n=18, window=d(L), tmp=d(L),im=d(L), power=d(n*(L/2+1)), median=d(L/2+1);
    let bias=1, norm=0;
    for(let i=0;i<L;i++) {window[i]=.5-.5*Math.cos(TAU*i/L);norm+=window[i]**2;}
    for(let i=1;i<=8;i++)bias+=1/(2*i+1)-1/(2*i);
    for(let t=0;t<n;t++){
        const start=(t<9?t:t+13)*RATE;
        let mu=0;
        for(let i=0;i<L;i++)mu+=x[i+start]; mu/=L;
        for(let i=0;i<L;i++)tmp[i]=(x[i+start]-mu)*window[i];
        im.fill(0); fft(tmp,im);
        for(let i=0;i<=L/2;i++)power[i*n+t]=tmp[i]**2+im[i]**2;
    }
    for(let i=0;i<=L/2;i++){
        const p=power.subarray(i*n,i*n+n); p.sort();
        median[i]=(p[8]+p[9])/(norm*RATE*bias);
    }
    return median;
}
function check(x){
    if(!x||x.length!==RATE*32)throw Error('需要两台各 32 秒的完整数据。');
    let mx=0;
    for(let i=0;i<x.length;i++){
        if(!Number.isFinite(x[i]))throw Error('应变中有缺失值。请改选两台都在采集的连续 32 秒。');
        mx=Math.max(mx,Math.abs(x[i]));
    }
    if(!(mx>1e-90 && mx<1e60))throw Error('这段没有可分析的波动，或数值超出范围。');
}
function whiten(x){
    check(x);
    const spec=noise(x), re=d(N), im=d(N), sd=d(K);
    let mu=0, a=0;
    for(let i=0;i<N;i++)mu+=x[HALF+i]; mu/=N;
    for(let i=0;i<N;i++){
        const t=Math.min(i,N-1-i)/RATE;
        re[i]=(x[HALF+i]-mu)*(t>=1?1:.5-.5*Math.cos(t*Math.PI));
    }
    fft(re,im);
    for(let k=K0;k<K1;k++){
        let j=k>>3, r=(k&7)/8;
        const p=spec[j]*(1-r)+spec[j+1]*r;
        if(!(p>0))throw Error('外侧背景不足，无法估计噪声。请检查补零或缺数。');
        sd[k-K0]=1/Math.sqrt(p);
        const s=sd[k-K0]*.5/RATE; // sqrt(4 df) / fs
        re[k]*=s; im[k]*=s;
        a+=re[k]**2+im[k]**2;
    }
    re.fill(0,0,K0); im.fill(0,0,K0);re.fill(0,K1);im.fill(0,K1);
    if(!Number.isFinite(a)||a<1e-6)throw Error('中心频带没有有效信号，请检查数据。');
    const wr=re.slice(),wi=im.slice();
    for(let k=K0;k<K1;k++){
        let w=Math.min((k-K0)/128,(K1-k)/512,1);
        w=(.5-.5*Math.cos(w*Math.PI))/Math.sqrt(K);
        wr[k]*=w;wi[k]*=w;
    }
    fft(wr,wi,true);
    return {re,im,sd,spec,white:wr};
}
const atoms=[];
function wavelets(){
    if(atoms.length)return atoms;
    for(const q of [5,13,30]){
        for(let i=0;i<21;i++){
            const f=30*Math.pow(12,i/20), sigma=f/q;
            const start=Math.max(K0,Math.floor((f-4*sigma)*16));
            const stop=Math.min(K1,Math.ceil((f+4*sigma)*16));
            let w=d(stop-start), n=0;
            for(let k=start;k<stop;k++){
                const u=(k/16-f)/sigma;
                w[k-start]=Math.exp(-.5*u*u);n+=w[k-start]**2;
            }
            for(let j=0;j<w.length;j++)w[j]/=Math.sqrt(n);
            atoms.push({q,f,start,w});
        }
    }
    return atoms;
}
function gauss(s,atom,tmp,out){
    const {r,i}=tmp,{start,w}=atom;
    r.fill(0);i.fill(0);
    for(let j=0;j<w.length;j++){
        let k=start+j;
        r[k]=s.re[k]*w[j]; i[k]=s.im[k]*w[j];
    }
    fft(r,i,true);
    for(let j=A-64;j<B+64;j++)out[j]=Math.sqrt(r[j]**2+i[j]**2);
}

function contrast(streams) {
  const tmp={r:d(N),i:d(N)},spec=[d(N),d(N)];
  const rows=Array.from({length:2},()=>Array.from({length:M},()=>({score:-1})));
  // Maximum over 63 Gaussian filters. Compare the peer inside ±24 samples.
  for(const atom of wavelets()){
    for(let m=0;m<2;m++)gauss(streams[m],atom,tmp,spec[m]);
    for(let m=0;m<2;m++)for(let b=0;b<M;b++){
      const start=A+b*W;
      const peak=posmax(spec[m],start,start+W),raw=spec[m][peak];
      const other=windowPeak(spec[1-m],peak,24);
      const score=Math.sqrt(Math.max(0,raw*raw-Math.max(0,other*other-4)));
      if(score>rows[m][b].score)rows[m][b]={
        site:m===0?'H1':'L1',sec:8+peak/RATE,score,raw,other,hz:atom.f,q:atom.q
      };
    }
  }
  return rows;
}
function reviewContext(channels){
    const fs=1024,n=32768,fmin=8,fmax=432,lo=fmin*32,hi=fmax*32;
    const spec=[],white=[],cols=2048,bands=75;
    for(const x of channels){
        const med=noise(x),d=new Float64Array(n),e=new Float64Array(n);
        let mu=0;for(const v of x)mu+=v/n;
        for(let j=0;j<n;j++){
            const t=Math.min(j,n-1-j)/fs;
            d[j]=(x[j]-mu)*(t>=.5?1:.5-.5*Math.cos(Math.PI*2*t));
        }
        fft(d,e);
        for(let k=lo;k<hi;k++){
            const u=k>>4,t=(k%16)/16,p=med[u]*(1-t)+med[u+1]*t;
            const s=p>0?Math.sqrt(4/32/p)/fs:0;
            d[k]*=s;e[k]*=s;
        }
        const a=new Float64Array(n),b=new Float64Array(n);
        const map=new Uint8Array(cols*bands);
        for(let h=0;h<bands;h++){
            const f=10*Math.pow(36,h/(bands-1)),sigma=f/8;
            const start=Math.max(lo,Math.floor(32*(f-4*sigma)));
            const end=Math.min(hi,Math.ceil(32*(f+4*sigma)));
            let norm=0;a.fill(0);b.fill(0);
            for(let k=start;k<end;k++){
                const w=Math.exp(-.5*((k/32-f)/sigma)**2);
                norm+=w*w; a[k]=w*d[k];b[k]=w*e[k];
            }
            fft(a,b,true);
            for(let i=0;i<cols;i++){
                let strongest=0;
                for(let j=i*16;j<(i+1)*16;j++)strongest=Math.max(strongest,a[j]*a[j]+b[j]*b[j]);
                map[h*cols+i]=Math.min(255,Math.round(24*Math.sqrt(strongest/norm)));
            }
        }
        a.fill(0);b.fill(0);
        for(let k=lo;k<hi;k++){
            const t=Math.min((k-lo)/128,(hi-k)/1024,1),w=(.5-.5*Math.cos(Math.PI*t))/Math.sqrt(hi-lo);
            a[k]=d[k]*w;b[k]=e[k]*w;
        }
        fft(a,b,true);
        white.push(Float32Array.from(a));spec.push({cols,bands,map});
    }
    return {white,spec};
}

return {fft,noise,whiten,contrast,reviewContext};
})();
if(typeof module!=='undefined')module.exports=ReviewDSP;
