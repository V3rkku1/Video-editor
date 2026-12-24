// Splits a finished song into voice, drums, bass and the rest, on this device, with Deezer's Spleeter.
// Gets left and right at 44100 Hz, returns 16-bit stereo for each part. Skipped: an FFT library, WebGPU.
import * as ort from './lib/ort.api.js';
const at=p=>new URL(p,import.meta.url).href,BASE='https://huggingface.co/Best-Practice/spleeter-4stems-onnx/resolve/486643021f18a4d057d282fff1d11b89a30e9887/',PARTS={vocals:19714141,drums:19714140,bass:19714139,other:19714140},ALL=Object.values(PARTS).reduce((a,b)=>a+b);
Object.assign(ort.env.wasm,{wasmPaths:{mjs:at('lib/ort.js'),wasm:at('lib/ort.wasm')},numThreads:self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1});
// The store speech.js keeps its models in
const db=new Promise((ok,no)=>{const r=indexedDB.open('snip-speech',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});db.catch(()=>{});
const kept=async(mode,f)=>{const q=f((await db).transaction('files',mode).objectStore('files'));return new Promise((ok,no)=>{q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)})};
let got=0;async function model(name){const id='spleeter/'+name,size=PARTS[name],old=await kept('readonly',s=>s.get(id)).catch(()=>null);if(old?.size===size){got+=size;return old.arrayBuffer()}
  const r=await fetch(`${BASE}${name}.fp16.onnx`);if(!r.ok)throw Error(`download failed (${r.status})`);const parts=[],from=r.body.getReader();for(let x;!(x=await from.read()).done;){parts.push(x.value);got+=x.value.length;postMessage({load:got/ALL})}const b=new Blob(parts);if(b.size!==size)throw Error('the download was cut off');await kept('readwrite',s=>s.put(b,id)).catch(()=>{});return b.arrayBuffer()}
const N=4096,HOP=1024,T=512,F=1024,PAD=N-HOP,W=Float32Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N)),COS=Float64Array.from({length:N/2},(_,i)=>Math.cos(2*Math.PI*i/N)),SIN=Float64Array.from({length:N/2},(_,i)=>Math.sin(2*Math.PI*i/N)),REV=Uint16Array.from({length:N},(_,i)=>{let r=0;for(let b=0;b<12;b++)r|=(i>>b&1)<<11-b;return r});
// In place; way 1 forward, -1 back
function fft(a,b,way){for(let i=0;i<N;i++){const j=REV[i];if(j>i){let t=a[i];a[i]=a[j];a[j]=t;t=b[i];b[i]=b[j];b[j]=t}}for(let n=2;n<=N;n*=2){const h=n/2,s=N/n;for(let i=0;i<N;i+=n)for(let j=0;j<h;j++){const c=COS[j*s],d=-SIN[j*s]*way,p=i+j,q=p+h,x=a[q]*c-b[q]*d,y=a[q]*d+b[q]*c;a[q]=a[p]-x;b[q]=b[p]-y;a[p]+=x;b[p]+=y}}}
onmessage=async({data:{l,r}})=>{try{const names=Object.keys(PARTS),nets=[];for(const n of names)nets.push(await ort.InferenceSession.create(await model(n)));postMessage({work:0});
  const len=l.length,frames=Math.ceil((PAD+len)/HOP),out=names.map(()=>new Int16Array(len*2)),tail=names.map(()=>[new Float32Array(N),new Float32Array(N)]),sum=new Float32Array(HOP);for(let i=0;i<HOP;i++)for(let k=i;k<N;k+=HOP)sum[i]+=W[k]**2;
  // Left and right go through one transform as the two halves of a complex number
  const A=new Float64Array(N),B=new Float64Array(N);
  for(let f0=0;f0<frames;f0+=T){const n=Math.min(T,frames-f0),re=new Float32Array(n*N),im=new Float32Array(n*N),mag=new Float32Array(2*T*F);
    for(let f=0;f<n;f++){const s=(f0+f)*HOP-PAD;for(let i=0;i<N;i++){A[i]=(l[s+i]||0)*W[i];B[i]=(r[s+i]||0)*W[i]}fft(A,B,1);re.set(A,f*N);im.set(B,f*N);for(let k=0;k<F;k++){const m=N-k&N-1;mag[f*F+k]=Math.hypot(A[k]+A[m],B[k]-B[m])/2;mag[(T+f)*F+k]=Math.hypot(B[k]+B[m],A[m]-A[k])/2}}
    const est=[];for(const[i,s]of nets.entries()){est.push((await s.run({x:new ort.Tensor('float32',mag,[2,1,T,F])})).y.data);postMessage({work:(f0+n*(i+1)/4)/frames})}
    const all=new Float32Array(2*T*F).fill(1e-10);for(const e of est)for(let i=0;i<all.length;i++)all[i]+=e[i]*e[i];
    est.forEach((e,q)=>{const mask=new Float32Array(2*(N/2+1)),K=N/2+1;for(let f=0;f<n;f++){for(const c of[0,1]){let mean=0;for(let k=0;k<F;k++){const i=(c*T+f)*F+k;mean+=mask[c*K+k]=(e[i]*e[i]+2.5e-11)/all[i]}mask.fill(mean/F,c*K+F,c*K+K)}
      for(let k=0;k<K;k++){const m=N-k&N-1,a=re[f*N+k],b=im[f*N+k],x=re[f*N+m],y=im[f*N+m],g=mask[k]/2,h=mask[K+k]/2,lr=(a+x)*g,li=(b-y)*g,rr=(b+y)*h,ri=(x-a)*h;A[k]=lr-ri;B[k]=li+rr;A[m]=lr+ri;B[m]=rr-li}
      fft(A,B,-1);const[u,v]=tail[q];for(let i=0;i<N;i++){u[i]+=A[i]/N*W[i];v[i]+=B[i]/N*W[i]}const s=(f0+f)*HOP-PAD;for(let i=0;i<HOP;i++){const o=s+i;if(o>=0&&o<len)for(const[c,d]of[[0,u],[1,v]])out[q][o*2+c]=Math.max(-1,Math.min(1,d[i]/sum[i]))*32767}for(const d of[u,v]){d.copyWithin(0,HOP);d.fill(0,N-HOP)}}})}
  postMessage({parts:out},out.map(o=>o.buffer))}catch(e){postMessage({error:e?.message||String(e)})}};
