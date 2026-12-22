// Turns speech into timed words, on this device. Skipped: a server, WebGPU, a tokenizer of our own.
import {pipeline,env,Tensor} from './lib/transformers.js';
const at=p=>new URL(p,import.meta.url).href,PART=30e6;
// Sizes catch a cut-off download before it is kept. The revision pins the exact files.
const MODELS={base:{rev:'608c49e61301901684bc36cac8f74b95ff6b5a8e',enc:23159167,dec:53712708},small:{rev:'65caa70f294b46e1c33ff820aae6b16d048ab818',enc:92240498,dec:156795750}};
Object.assign(env,{useBrowserCache:false,useWasmCache:false,allowLocalModels:false});
Object.assign(env.backends.onnx.wasm,{wasmPaths:{mjs:at('lib/ort.mjs'),wasm:at('lib/ort.wasm')},numThreads:self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1});
const db=new Promise((ok,no)=>{const r=indexedDB.open('snip-speech',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});db.catch(()=>{});
const kept=async(mode,f)=>{const q=f((await db).transaction('files',mode).objectStore('files'));return new Promise((ok,no)=>{q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)})};
let local,sums;
async function read(url,seen){const r=await fetch(url);if(!r.ok)throw Error(`download failed (${r.status})`);const parts=[],from=r.body.getReader();for(let x;!(x=await from.read()).done;){parts.push(x.value);seen(x.value.length)}return new Blob(parts)}
async function file(url){const m=url.match(/whisper-(\w+)_timestamped\/resolve\/\w+\/(.+)$/);if(!m)return fetch(url);const[,name,path]=m,want={'onnx/encoder_model_quantized.onnx':MODELS[name].enc,'onnx/decoder_model_merged_quantized.onnx':MODELS[name].dec}[path],id=`${name}/${MODELS[name].rev}/${path}`;
  const old=await kept('readonly',s=>s.get(id)).catch(()=>null);if(old)return new Response(old);
  const seen=n=>{if(want){sums.got+=n;postMessage({load:sums.got/(MODELS[name].enc+MODELS[name].dec)})}};let blob;
  if(local){const before=sums.got;try{const base=at(`models/${name}/${path.replace(/^onnx\//,'')}`),n=want?Math.ceil(want/PART):0,list=[];if(want)for(let i=0;i<n;i++)list.push(await read(`${base}.${i}.bin`,seen));else list.push(await read(base,seen));blob=new Blob(list);if(want&&blob.size!==want)throw Error('wrong size')}catch{blob=null;sums.got=before}}
  blob??=await read(url,seen);if(want&&blob.size!==want)throw Error('the download was cut off');
  await kept('readwrite',s=>s.put(blob,id)).catch(()=>{});return new Response(blob)}
env.fetch=file;
let asr,loaded;
async function language(sound){const{input_features}=await asr.processor(sound),g=asr.model.generation_config,{logits}=await asr.model({input_features,decoder_input_ids:new Tensor('int64',BigInt64Array.of(BigInt(g.decoder_start_token_id)),[1,1])}),d=logits.data;
  return Object.entries(g.lang_to_id).reduce((a,b)=>d[b[1]]>d[a[1]]?b:a)[0].slice(2,-2)}
onmessage=async({data:{model,sound,lang,web}})=>{try{
  if(model){local=web;sums={got:0};if(loaded!==model){await asr?.dispose();asr=null;asr=await pipeline('automatic-speech-recognition',`onnx-community/whisper-${model}_timestamped`,{device:'wasm',dtype:'q8',revision:MODELS[model].rev});loaded=model}return postMessage({ready:true})}
  lang||=await language(sound);const r=await asr(sound,{language:lang,task:'transcribe',return_timestamps:'word'});
  postMessage({lang,words:r.chunks.map(c=>({text:c.text,from:c.timestamp[0],to:c.timestamp[1]??c.timestamp[0]+.3}))})
}catch(e){postMessage({error:e?.message||String(e)})}};
