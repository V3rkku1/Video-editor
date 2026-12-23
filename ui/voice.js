// Pitch correction, vocoder and SoundFont reading for the music maker. Skipped: a DSP or SoundFont library
const Voice=(()=>{
const mono=b=>{const n=b.numberOfChannels,o=new Float32Array(b.length);for(let c=0;c<n;c++){const d=b.getChannelData(c);for(let i=0;i<o.length;i++)o[i]+=d[i]/n}return o};
// Pitch in Hz every 10 ms, 0 where there is none (the YIN method on a quarter of the samples)
function pitches(x,R){const r=R/4,n=x.length>>2,y=new Float32Array(n);for(let i=0;i<n;i++)y[i]=(x[4*i]+x[4*i+1]+x[4*i+2]+x[4*i+3])/4;const hop=r/100,W=Math.round(r*.025),lo=Math.floor(r/900),hi=Math.ceil(r/70),out=new Float32Array(Math.ceil(n/hop)),D=new Float32Array(hi+2);
  for(let k=0;k<out.length;k++){const s=Math.round(k*hop-(W+hi)/2);if(s<0||s+W+hi+2>n)continue;let e=0;for(let i=0;i<W;i++)e+=y[s+i]**2;if(e/W<1e-5)continue;let sum=0,best=0;
    for(let l=1;l<=hi+1;l++){let d=0;for(let i=0;i<W;i++){const v=y[s+i]-y[s+i+l];d+=v*v}sum+=d;D[l]=sum?d*l/sum:1}
    for(let l=lo;l<=hi;l++)if(D[l]<.18){while(l<hi&&D[l+1]<D[l])l++;best=l;break}
    if(best){const a=D[best-1],b=D[best],c=D[best+1],w=a+c-2*b;out[k]=r/(best+(w?(a-c)/2/w:0))}}
  return out.map((v,i)=>i&&i<out.length-1?[out[i-1],v,out[i+1]].sort((a,b)=>a-b)[1]:v)}
// Moves every sung note to the nearest note of the scale. Grains one period long are laid closer or wider apart, so the voice keeps its character
const done=new WeakMap;
function tuned(b,root,steps,much){const key=[root,steps,much].join(),had=done.get(b);if(had?.key===key)return had.b;const R=b.sampleRate,x=mono(b),f=pitches(x,R),N=x.length,at=i=>f[Math.min(f.length-1,Math.round(i/R*100))]||0,marks=[];
  for(let t=0;t<N;){const p=at(t),P=p?R/p:R*.008;let m=Math.round(t);if(p){let top=-Infinity;for(let i=Math.max(0,Math.round(t-P*.2));i<Math.min(N,t+P*.2);i++)if(x[i]>top){top=x[i];m=i}}marks.push([m,Math.round(P),p]);t=Math.max(t+P*.5,m+P)}
  const out=Array.from({length:b.numberOfChannels},()=>new Float32Array(N)),sum=new Float32Array(N),src=out.map((_,c)=>b.getChannelData(c));let j=0,ratio=1;
  for(let t=0;t<N;){while(j<marks.length-1&&Math.abs(marks[j+1][0]-t)<=Math.abs(marks[j][0]-t))j++;const[m,P,p]=marks[j];let want=1;
    if(p){const n=69+12*Math.log2(p/440);let near=99;for(let q=Math.floor(n)-6;q<n+7;q++)if(steps.includes(((q-root)%12+12)%12)&&Math.abs(q-n)<Math.abs(near))near=q-n;want=2**(near*much/12)}ratio+=(want-ratio)*.35;
    const o=Math.round(t);for(let i=-P;i<P;i++){const a=o+i,s=m+i;if(a<0||a>=N||s<0||s>=N)continue;const w=.5+.5*Math.cos(Math.PI*i/P);sum[a]+=w;for(let c=0;c<out.length;c++)out[c][a]+=src[c][s]*w}
    t+=p?P/ratio:P}
  const r=new AudioBuffer({numberOfChannels:out.length,length:N,sampleRate:R});out.forEach((d,c)=>{for(let i=0;i<N;i++)d[i]/=Math.max(.5,sum[i]);r.copyToChannel(d,c)});done.set(b,{key,b:r});return r}
// How loud each of 16 parts of the voice is, 200 times a second
const FC=Array.from({length:16},(_,i)=>130*(7200/130)**(i/15)),known=new WeakMap;
function bands(b){if(known.has(b))return known.get(b);const x=mono(b),R=b.sampleRate,hop=R/200,n=Math.max(2,Math.ceil(x.length/hop)+1),env=FC.map(f=>{const w=2*Math.PI*f/R,al=Math.sin(w)/8,a0=1+al,k=al/a0,a1=-2*Math.cos(w)/a0,a2=(1-al)/a0,s=1-Math.exp(-2*Math.PI*30/R),o=new Float32Array(n);let x1=0,x2=0,y1=0,y2=0,e=0;for(let i=0,j=0;i<x.length;i++){const y=k*(x[i]-x2)-a1*y1-a2*y2;x2=x1;x1=x[i];y2=y1;y1=y;e+=(Math.abs(y)-e)*s;if(i>=j*hop)o[j++]=e}return o});known.set(b,env);return env}
// One key of the vocoder: a synth note that speaks. Returns the function that stops it
function speak(ctx,b,noise,out,f,at,len,v,from){const env=bands(b),i0=Math.floor(from*env[0].length),long=(env[0].length-i0)/200,T=Math.max(.03,len?Math.min(len,long):long),n=Math.max(2,Math.floor(T*200)),bus=new GainNode(ctx,{gain:v*9}),all=[-7,7].map(detune=>new OscillatorNode(ctx,{type:'sawtooth',frequency:f,detune})),hiss=new AudioBufferSourceNode(ctx,{buffer:noise,loop:true}),air=new GainNode(ctx,{gain:.5});hiss.connect(air);
  FC.forEach((frequency,i)=>{const q=new BiquadFilterNode(ctx,{type:'bandpass',frequency,Q:5}),g=new GainNode(ctx,{gain:0});for(const o of all)o.connect(q);if(i>11)air.connect(q);const c=new Float32Array(n);for(let j=0;j<n;j++)c[j]=env[i][i0+j]||0;g.gain.setValueCurveAtTime(c,at,T);q.connect(g).connect(bus)});
  bus.connect(out);for(const o of[...all,hiss])o.start(at);const off=t=>{bus.gain.setTargetAtTime(0,t,.012);for(const o of[...all,hiss])o.stop(t+.08)};off(at+T);hiss.onended=()=>bus.disconnect();return t=>off(Math.min(t,at+T))}

// SoundFont 2: presets made of instruments made of samples. The file is untrusted, so every index is checked
function font(buf){const d=new DataView(buf),str=(o,n)=>{let s='';for(let i=0;i<n&&d.getUint8(o+i);i++)s+=String.fromCharCode(d.getUint8(o+i));return s},C={},walk=(o,e)=>{while(o+8<=e){const id=str(o,4),n=d.getUint32(o+4,true),z=Math.min(e,o+8+n);if(id==='LIST'||id==='RIFF')walk(o+12,z);else C[id]=[o+8,z-o-8];o+=8+n+(n&1)}};
  if(str(0,4)!=='RIFF'||str(8,4)!=='sfbk')throw Error('this is not a SoundFont');walk(0,buf.byteLength);const rows=(id,size,f)=>{if(!C[id])throw Error('the SoundFont is damaged');return Array.from({length:Math.floor(C[id][1]/size)},(_,i)=>f(C[id][0]+i*size))},u=o=>d.getUint16(o,true),l=o=>d.getUint32(o,true);
  const bag=o=>u(o),gen=o=>[u(o),d.getInt16(o+2,true),d.getUint8(o+2),d.getUint8(o+3)],P={bag:rows('pbag',4,bag),gen:rows('pgen',4,gen)},I={bag:rows('ibag',4,bag),gen:rows('igen',4,gen)},inst=rows('inst',22,o=>u(o+20)),smp=rows('shdr',46,o=>({from:l(o+20),to:l(o+24),a:l(o+28),b:l(o+32),rate:l(o+36),key:d.getUint8(o+40),cents:d.getInt8(o+41)}));
  // The zones of one preset or instrument. A first zone that points nowhere holds the settings for all others
  const zones=(X,a,b,last)=>{const out=[];let all={};for(let i=a;i<b;i++){const z={};for(let g=X.bag[i];g<X.bag[i+1];g++){const r=X.gen[g];if(!r)break;z[r[0]]=r[0]===43||r[0]===44?[r[2],r[3]]:r[1]}if(z[last]==null){if(i===a)all=z;continue}out.push({...all,...z})}return out};
  const list=rows('phdr',38,o=>({name:str(o,20).trim(),id:u(o+22)+':'+u(o+20),bag:u(o+24),bank:u(o+22),n:u(o+20)})),presets=list.slice(0,-1).map((p,i)=>({...p,end:list[i+1].bag})).sort((a,b)=>a.bank-b.bank||a.n-b.n),made=new Map,sounds=new Map;
  const regions=id=>{if(made.has(id))return made.get(id);const p=presets.find(p=>p.id===id),out=[];if(p)for(const z of zones(P,p.bag,p.end,41))if(inst[z[41]+1]!=null)for(const y of zones(I,inst[z[41]],inst[z[41]+1],53)){const s=smp[y[53]&65535],both=k=>[Math.max(z[k]?.[0]??0,y[k]?.[0]??0),Math.min(z[k]?.[1]??127,y[k]?.[1]??127)],g=(k,x=0)=>(y[k]??x)+(z[k]??0);if(!s||s.to<=s.from||s.rate<400)continue;
      out.push({key:both(43),vel:both(44),s,i:y[53]&65535,root:y[58]>=0?y[58]:s.key>127?60:s.key,cents:g(51)*100+g(52)+s.cents,follow:g(56,100)/100,skip:(y[0]||0)+(y[4]||0)*32768,a:s.a-s.from+(y[2]||0)+(y[45]||0)*32768,b:s.b-s.from+(y[3]||0)+(y[50]||0)*32768,loop:(y[54]&1)===1,gain:10**(-Math.max(0,g(48))*.4/200),pan:Math.max(-1,Math.min(1,g(17)/500)),fc:8.176*2**(g(8,13500)/1200),att:2**(g(34,-12000)/1200),hold:2**(g(35,-12000)/1200),dec:2**(g(36,-12000)/1200),sus:10**(-Math.max(0,g(37))/200),rel:2**(g(38,-12000)/1200)})}
    made.set(id,out);return out};
  const sound=r=>{if(sounds.has(r.i))return sounds.get(r.i);const o=C.smpl[0]+r.s.from*2,n=Math.min(r.s.to-r.s.from,Math.floor((C.smpl[0]+C.smpl[1]-o)/2));let b=null;if(n>1){b=new AudioBuffer({length:n,sampleRate:Math.max(8000,Math.min(96000,r.s.rate))});const c=b.getChannelData(0);for(let i=0;i<n;i++)c[i]=d.getInt16(o+i*2,true)/32768}sounds.set(r.i,b);return b};
  if(!C.smpl||!presets.length)throw Error('the SoundFont is empty');
  const play=(ctx,id,out,p,at,len,v)=>{const vel=Math.max(1,Math.round(v*127)),offs=[];for(const r of regions(id)){if(p<r.key[0]||p>r.key[1]||vel<r.vel[0]||vel>r.vel[1])continue;const b=sound(r);if(!b)continue;const R=b.sampleRate,s=new AudioBufferSourceNode(ctx,{buffer:b,playbackRate:r.s.rate/R*2**(((p-r.root)*r.follow*100+r.cents)/1200)}),g=new GainNode(ctx,{gain:0}),top=v*v*r.gain*.7,q=g.gain;if(r.loop&&r.b>r.a){s.loop=true;s.loopStart=r.a/R;s.loopEnd=r.b/R}
      let last=s;if(r.fc<15000){const f=new BiquadFilterNode(ctx,{type:'lowpass',frequency:r.fc,Q:.7});last=last.connect(f)}last=last.connect(g);if(r.pan)last=last.connect(new StereoPannerNode(ctx,{pan:r.pan}));last.connect(out);const up=Math.max(.001,Math.min(r.att,20)),h=Math.min(r.hold,20);
      q.setValueAtTime(0,at);if(len&&len<up)q.linearRampToValueAtTime(top*len/up,at+len);else{q.linearRampToValueAtTime(top,at+up);if(!len||len>up+h)q.setTargetAtTime(top*r.sus,at+up+h,Math.max(.005,Math.min(r.dec,60)/6))}s.start(at,Math.max(0,r.skip)/R);s.onended=()=>last.disconnect();
      const off=t=>{const k=Math.max(.01,Math.min(r.rel,8)/6);q.setTargetAtTime(0,t,k);s.stop(t+k*7)};if(len)off(at+len);offs.push(t=>{q.cancelScheduledValues(t);off(t)})}return t=>{if(!len)for(const f of offs)f(t)}};
  return{presets:presets.map(p=>[p.id,p.name||p.id]),play}}
return{tuned,speak,font,pitches}})();
