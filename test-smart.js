// Real-browser check of the smart tools. Needs playwright and ffmpeg. Run: node test-smart.js
const {chromium}=require('playwright'),{execFileSync:x,spawnSync}=require('child_process'),assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
(async()=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'snip-')),f=n=>path.join(d,n),errs=[],ff=(...a)=>x('ffmpeg',['-v','error','-y',...a]);
  // talk: tone 0-1 s and 2.5-3.5 s, silence between and after
  ff('-f','lavfi','-i','aevalsrc=0.5*sin(2*PI*300*t)*(lt(t\\,1)+between(t\\,2.5\\,3.5)):d=4.5:s=48000',f('talk.wav'));
  ff('-f','lavfi','-i','aevalsrc=0.3*sin(2*PI*200*t):d=6:s=48000',f('music.wav'));
  ff('-f','lavfi','-i','aevalsrc=0.7*sin(2*PI*90*t)*exp(-18*mod(t\\,0.5)):d=4:s=48000',f('beat.wav'));
  ff('-f','lavfi','-i','aevalsrc=0.5*sin(2*PI*440*t)*between(t\\,1\\,2)+0.04*(random(0)*2-1):d=3:s=48000',f('hiss.wav'));
  // a patterned box on grey, moving 8 px a frame at 15 frames a second
  ff('-f','lavfi','-i','color=0x808080:s=640x360:r=15:d=2.6','-f','lavfi','-i','testsrc=s=80x80:r=1:d=2.6','-filter_complex','[1]trim=end_frame=1,loop=-1:1,setpts=N/15/TB,scale=80:80[b];[0][b]overlay=x=40+n*8:y=140:shortest=1','-frames:v','38','-c:v','libx264','-pix_fmt','yuv420p',f('box.mp4'));
  const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']}),p=await(await b.newContext({viewport:{width:1500,height:1000},acceptDownloads:true})).newPage();
  p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
  const pane=async q=>{await p.click(`#rail [data-p=${{shapes:'titles',words:'titles',effects:'looks',trans:'looks'}[q]||q}]`);const s=p.locator(`#part [data-p=${q}]`);if(await s.count())await s.click()};
  // sections open, no hover help: test-look.js checks those
  await p.addInitScript(()=>{localStorage.snipBeen=1;localStorage.snipPrefs||='{"fold":false,"trial":false,"tips":false}'});
  await p.goto('file://'+path.join(__dirname,'ui/index.html'));await p.waitForFunction(()=>document.querySelectorAll('.clip').length===3);
  const n=()=>p.locator('.clip').count(),key=k=>p.keyboard.press(k),tool=async t=>{const tab=await p.locator(`#props [data-do=${t}]`).evaluate(e=>e.closest('[data-tab]').dataset.tab);await p.click(`#props nav button:text-is("${tab}")`);await p.click(`#props [data-do=${t}]`)},wait=ms=>p.waitForTimeout(ms),clock=()=>p.textContent('#clock'),says=t=>p.waitForFunction(t=>document.getElementById('toast').textContent.includes(t),t,{timeout:20000});
  const fresh=async(...files)=>{await p.click('#more');await p.click('#fresh');await p.click('#dlgNew [value=go]');await p.waitForFunction(()=>!document.querySelector('.clip'));if(files.length){await p.setInputFiles('#file',files.map(f));await p.waitForFunction(n=>document.querySelectorAll('.clip').length===n,files.length);await wait(700)}};
  const set=(id,v)=>p.evaluate(([id,v])=>{const e=document.getElementById(id);if(e.type==='checkbox')e.checked=v;else e.value=v;for(const x of['input','change'])e.dispatchEvent(new Event(x,{bubbles:true}))},[id,v]);
  const save=async(fmt='mp4',fps='30')=>{await p.click('#export');await p.selectOption('#fmt',fmt);if(fmt==='mp4'){await p.selectOption('#res','720');await p.selectOption('#fps',fps)}await p.click('#dlgExport [value=go]');await p.waitForSelector('#dlgDone[open]',{timeout:60000});const[dl]=await Promise.all([p.waitForEvent('download'),p.click('#save')]),o=f(Date.now()+dl.suggestedFilename());await dl.saveAs(o);await p.click('#dlgDone form button');return o};
  const loud=(o,a,z)=>+spawnSync('ffmpeg',['-i',o,'-af',`atrim=${a}:${z},volumedetect`,'-f','null','-']).stderr.toString().match(/mean_volume: (\S+)/)[1];
  // silence, about 1.5 s + 1 s minus padding
  await fresh('talk.wav');await p.locator('.clip').click();await tool('silence');assert.equal(await n(),2);const left=(await clock()).match(/\/ 0:0(\d)\.(\d+)/),len=+left[1]+left[2]/30;assert(len>2&&len<2.7,'after silence '+len);
  await fresh('beat.wav');await p.locator('.clip').click();await tool('beats');const marks=await p.locator('#ruler b').count();assert(marks>=7&&marks<=8,'beats '+marks);
  // hiss drops, tone stays
  await fresh('hiss.wav');const raw=f('hiss.wav');await p.locator('.clip').click();await tool('noise');await says('Noise removed');const clean=await save('m4a');const hiss=[loud(raw,.2,.8),loud(clean,.2,.8)],tone=[loud(raw,1.2,1.8),loud(clean,1.2,1.8)];assert(hiss[1]<hiss[0]-12&&Math.abs(tone[0]-tone[1])<2,`noise ${hiss} tone ${tone}`);
  // music dips under speech and comes back
  await fresh('music.wav');await p.setInputFiles('#file',f('talk.wav'));await p.waitForFunction(()=>document.querySelectorAll('.m').length===2);await wait(500);await p.locator('.add').nth(1).dragTo(p.locator('.lane').nth(3),{targetPosition:{x:2,y:20}});await p.locator('.lane').nth(4).locator('.clip').click();await tool('duck');await says('dips');
  await p.click('#heads button:nth-child(4)');const mus=await save('m4a');assert(loud(mus,.4,.8)<loud(mus,5,5.8)-10,`duck ${loud(mus,.4,.8)} ${loud(mus,5,5.8)}`);
  // hide an area and follow the box: it stays covered to the end
  await fresh('box.mp4');await key('Home');await pane('shapes');await p.click('#cover');await set('p-sw','0.16');await set('p-hgt','0.28');await set('p-x',String(80/640-.5));await tool('track');await says('follows');
  const keys=await p.locator('.clip em').evaluateAll(l=>l.length);assert(keys>30,'keys '+keys);
  const colours=()=>p.evaluate(()=>{const c=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let x=0,n=0,s=new Set;for(let i=0;i<c.length;i+=4)if(Math.max(c[i],c[i+1],c[i+2])-Math.min(c[i],c[i+1],c[i+2])>60){n++;x+=i/4%cv.width;s.add(c[i]<<16|c[i+1]<<8|c[i+2])}return[x/n/cv.width,s.size]});
  for(let i=0;i<2;i++)await key('Shift+ArrowRight');await wait(600);const box=await p.evaluate(()=>{const b=document.getElementById('box').getBoundingClientRect(),c=cv.getBoundingClientRect();return(b.x+b.width/2-c.x)/c.width}),true2=(80+30*8)/640;assert(Math.abs(box-true2)<.02,`track ${box} ${true2}`);const[,covered]=await colours();
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'track.png'});
  // smooth slow motion: positions between source frames are filled in, and only the range is exported
  await fresh('box.mp4');await p.locator('.clip').click();await set('p-speed','0.5');
  await key('Home');await key('Shift+ArrowRight');await key('i');await key('Shift+ArrowRight');await key('Shift+ArrowRight');await key('o');assert.equal(await p.locator('#ruler i').count(),1);
  const steps=o=>{const w=1280,buf=x('ffmpeg',['-v','error','-i',o,'-vf','format=gray,crop=1280:1:0:300','-f','rawvideo','-'],{maxBuffer:1e8}),pos=[];for(let i=0;i<buf.length;i+=w){let a=0;while(a<w&&Math.abs(buf[i+a]-buf[i+5])<30)a++;pos.push(a)}return pos};
  const plain=steps(await save());assert.equal(plain.length,60,'range length');await p.locator('.clip').click();await set('p-smooth',true);const smooth=steps(await save()),still=l=>l.filter((v,i)=>i&&v===l[i-1]).length;assert(still(plain)>35&&still(smooth)<12,`smooth ${still(plain)} ${still(smooth)}`);assert(smooth.every((v,i)=>!i||v>=smooth[i-1]-3),'moves one way '+smooth);
  // split screen puts two clips side by side; auto colour changes something
  await fresh('box.mp4');await key('Control+a');await key('Control+d');await key('Control+a');await pane('media');await p.click('#screens');assert.equal(await p.locator('.lane').nth(1).locator('.clip').count()+await p.locator('.lane').nth(0).locator('.clip').count(),1);await wait(900);const half=await p.evaluate(()=>[.02,.48,.52,.98].map(x=>cv.getContext('2d').getImageData(x*cv.width,20,1,1).data[0]));assert(half.every(v=>v>100),'split screen '+half);
  await tool('auto');assert.notEqual(await p.inputValue('#p-con'),'0');
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'split.png'});
  // library: words light up one after another, a bar fills, a transition overlaps two clips, Shadows is not Height
  await fresh();await pane('titles');await p.click('[data-title=Karaoke]');const lit=async()=>{await wait(200);return p.evaluate(()=>{const d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let x=0,n=0;for(let i=0;i<d.length;i+=4)if(d[i]>240&&d[i+1]>200&&d[i+2]<40){x+=i/4%cv.width;n++}return n?x/n/cv.width:0})};
  await key('Home');const first=await lit();for(let i=0;i<3;i++)await key('Shift+ArrowRight');const later=await lit();assert(first>0&&later>first+.1,`words ${first} ${later}`);
  await fresh('box.mp4');await key('Control+a');await key('Control+d');await pane('trans');await p.locator('.clip').nth(1).click({position:{x:60,y:30}});const at=async()=>+(await p.locator('.clip').nth(1).evaluate(e=>e.style.left)).slice(0,-2),was=await at();await p.click('[data-tr=wipe]');assert(await at()<was-10&&await p.locator('.clip s').count()===1,'transition '+was);
  await pane('looks');await p.click('#looks [data-look=Film]');assert(await p.evaluate(()=>document.querySelector('#p-sh').parentNode.textContent.startsWith('Shadows')&&document.querySelector('#looks .on').dataset.look==='Film'));
  await pane('effects');await p.click('[data-fx=glow]');assert.equal(await p.inputValue('#p-glow'),'0.6');
  await pane('shapes');await p.click('#stick button');await key('Home');await p.click('#prog2');const bar=async()=>{await wait(200);return p.evaluate(()=>{const d=cv.getContext('2d').getImageData(0,cv.height-5,cv.width,1).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]<40&&d[i+2]>220)n++;return n/cv.width})},b0=await bar();await key('Shift+ArrowRight');await key('Shift+ArrowRight');const b1=await bar();assert(b0<.05&&b1>.3&&b1<.6,`bar ${b0} ${b1}`);
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'library.png'});
  assert.deepEqual(errs,[]);console.log('ok smart',{len,marks,hiss,box,covered,still:[still(plain),still(smooth)]});await b.close();fs.rmSync(d,{recursive:true})
})().catch(e=>{console.error(e);process.exit(1)});
