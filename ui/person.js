// Finds the person in a picture, on this device. Gets RGBA, returns for each point how much of it is person (0-255).
// The small model keeps up with playback; the fine one gives clean edges and takes about a quarter of a second.
import * as ort from './lib/ort.api.js';
const at=p=>new URL(p,import.meta.url).href,nets={};
Object.assign(ort.env.wasm,{wasmPaths:{mjs:at('lib/ort.js'),wasm:at('lib/ort.wasm')},numThreads:self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1});
const load=async f=>{const r=await fetch(at(`lib/${f}.onnx`));if(!r.ok)throw Error('a file of the app is missing');return ort.InferenceSession.create(await r.arrayBuffer())};
let line=Promise.resolve();onmessage=({data:{id,rgba,w,h,fine}})=>{line=line.then(async()=>{try{const f=fine?'person-fine':'person',s=await(nets[f]??=load(f)),N=w*h,x=new Float32Array(N*3),d=fine?127.5:255,z=fine?1:0;for(let i=0;i<N;i++)for(let j=0;j<3;j++)x[j*N+i]=rgba[i*4+j]/d-z;
  const y=(await s.run({[s.inputNames[0]]:new ort.Tensor('float32',x,[1,3,h,w])}))[s.outputNames[0]].data,m=new Uint8ClampedArray(N);for(let i=0;i<N;i++)m[i]=y[i]*255;postMessage({id,m},[m.buffer])
}catch(e){postMessage({id,error:e?.message||String(e)})}})};
