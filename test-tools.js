// Real-browser check of the editing tools. Needs playwright and ffmpeg. Run: node test-tools.js
const {chromium}=require('playwright'),{execFileSync:x,spawnSync}=require('child_process'),assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
(async()=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'snip-')),f=n=>path.join(d,n),errs=[];
  // red for one second, then blue; tone only in the first half
  x('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=red:s=320x180:r=30:d=1','-f','lavfi','-i','color=blue:s=320x180:r=30:d=1','-f','lavfi','-i','sine=440:d=1','-filter_complex','[0][1]concat=n=2[v];[2]apad=whole_dur=2[a]','-map','[v]','-map','[a]','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',f('rb.mp4')]);
  fs.writeFileSync(f('s.srt'),'1\r\n00:00:00,500 --> 00:00:01,250\r\n<i>Hello</i>\r\nthere\r\n\r\n2\r\n00:00:01,500 --> 00:00:02,000\r\nBye\r\n');
  const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  const p=await(await b.newContext({viewport:{width:1500,height:1000},acceptDownloads:true})).newPage();
  p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
  const pane=async q=>{await p.click(`#rail [data-p=${{shapes:'titles',words:'titles',effects:'looks',trans:'looks'}[q]||q}]`);const s=p.locator(`#part [data-p=${q}]`);if(await s.count())await s.click()};
  // sections open, no hover help: test-look.js checks those
  await p.addInitScript(()=>{localStorage.snipBeen=1;localStorage.snipPrefs||='{"fold":false,"trial":false,"tips":false}'});
  await p.goto('file://'+path.join(__dirname,'ui/index.html'));await p.waitForFunction(()=>document.querySelectorAll('.clip').length===3);
  const wait=ms=>p.waitForTimeout(ms),n=()=>p.locator('.clip').count(),key=k=>p.keyboard.press(k),menu=async i=>{await p.click('#more');await p.click('#'+i)},tool=async t=>{const tab=await p.locator(`#props [data-do=${t}]`).evaluate(e=>e.closest('[data-tab]').dataset.tab);await p.click(`#props nav button:text-is("${tab}")`);await p.click(`#props [data-do=${t}]`)};
  const px=(x,y=.5)=>p.evaluate(([x,y])=>[...cv.getContext('2d').getImageData(x*cv.width,y*cv.height,1,1).data],[x,y]),red=c=>c[0]>180&&c[2]<80,blue=c=>c[2]>180&&c[0]<80,black=c=>c[0]+c[1]+c[2]<30;
  const set=(id,v)=>p.evaluate(([id,v])=>{const e=document.getElementById(id);if(e.type==='checkbox')e.checked=v;else e.value=v;for(const x of['input','change'])e.dispatchEvent(new Event(x,{bubbles:true}))},[id,v]);
  const down=async go=>{const[dl]=await Promise.all([p.waitForEvent('download'),go()]),o=f(dl.suggestedFilename());await dl.saveAs(o);return o},fresh=async()=>{await menu('fresh');await p.click('#dlgNew [value=go]');await p.waitForFunction(()=>!document.querySelector('.clip'))};
  // theme: dark first, remembered
  const bg=()=>p.evaluate(()=>getComputedStyle(document.body).backgroundColor);assert.equal(await bg(),'rgb(39, 39, 39)');await menu('settings');await p.selectOption('#look','light');assert.equal(await bg(),'rgb(220, 220, 222)');await p.selectOption('#look','dark');await key('Escape');
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'dark.png'});
  // many clips at once
  await p.locator('#ruler').click({position:{x:300,y:10}});await key('Control+a');await key('Control+c');await key('Control+v');assert.equal(await n(),6);await key('Delete');assert.equal(await n(),3);await key('Control+z');assert.equal(await n(),6);
  await fresh();await p.setInputFiles('#file',f('rb.mp4'));await p.waitForSelector('.clip');await wait(900);
  // crop, flip, shape, keyframes
  await p.locator('.clip').click();await set('p-cl','0.5');assert(black(await px(.2))&&red(await px(.8)),'crop');await tool('flipX');await set('p-cl','0');
  await key('Home');await pane('shapes');await p.click('#shape');await set('p-x','-0.3');await tool('key');await key('Shift+ArrowRight');await set('p-x','0.3');assert.equal(await p.locator('.clip em').count(),2);await wait(200);await set('p-color','#00ff00');
  const at=async()=>p.evaluate(()=>{const c=cv.getContext('2d').getImageData(0,cv.height/2|0,cv.width,1).data;let s=0,n=0;for(let i=0;i<c.length;i+=4)if(c[i+1]>200&&c[i]<90){s+=i/4;n++}return s/n/cv.width});
  await wait(300);assert(Math.abs(await at()-.8)<.02,'last key '+await at());await key('Home');await wait(300);assert(Math.abs(await at()-.2)<.02,'first key '+await at());for(let i=0;i<15;i++)await key('ArrowRight');await wait(400);assert(Math.abs(await at()-.5)<.03,'between keys '+await at());
  await key('Control+z');await key('Delete');for(const c of await p.locator('.clip').all())if((await c.textContent()).includes('Shape')){await c.click();await key('Delete')}assert.equal(await n(),1);
  // project file round trip, before the slower tools
  const proj=await down(()=>menu('saveAs'));await fresh();await p.setInputFiles('#projFile',proj);await p.waitForSelector('.clip');await wait(700);await key('Home');await wait(400);assert(red(await px(.5)),'project opens');
  // a hostile project cannot inject markup
  const S={clips:[{id:'a"><img src=x onerror=alert(1)>',type:'text',lane:0},{id:'ok',type:'text',lane:0,dur:2,text:'<img src=x>',color:'"><b>',tin:'constructor'}],lanes:[{id:0,name:'<img src=x>',a:0}],bin:[],off:[],ratio:'16:9'},h=Buffer.from(JSON.stringify({S,media:[]})),len=Buffer.alloc(4);len.writeUInt32LE(h.length);
  fs.writeFileSync(f('evil.snip'),Buffer.concat([Buffer.from('SNIP1'),len,h]));await p.setInputFiles('#projFile',f('evil.snip'));await p.click('#dlgNew [value=go]');await p.waitForFunction(()=>document.querySelectorAll('.lane').length===1);assert.equal(await n(),1);await p.locator('.clip').click();assert.equal(await p.locator('#time img, #props img').count(),0);assert.equal(await p.inputValue('#p-color'),'#ffffff');
  await p.setInputFiles('#projFile',f('rb.mp4'));await p.click('#dlgNew [value=go]');await p.waitForFunction(()=>/not a Snip project/.test(toast.textContent));
  await p.setInputFiles('#projFile',proj);await p.click('#dlgNew [value=go]');await p.waitForFunction(()=>document.querySelectorAll('.lane').length===5&&document.querySelector('.clip'));await wait(900);
  // reverse: blue first, and the tone moves to the second half
  await p.locator('.clip').click();await tool('reverse');await p.waitForFunction(()=>/reversed/.test(document.querySelector('.clip').textContent),null,{timeout:30000});await wait(700);await key('Home');await wait(500);assert(blue(await px(.5)),'reversed '+await px(.5));
  // freeze adds 2 s, detach moves the sound
  await key('Shift+ArrowRight');await wait(500);await p.locator('.clip').click();await tool('freeze');await p.waitForFunction(()=>document.querySelectorAll('.clip').length===3);assert.match(await p.textContent('#clock'),/\/ 0:04\.0/);
  await p.locator('.lane').nth(2).locator('.clip').first().click();await tool('detach');assert.equal(await p.locator('.lane').nth(3).locator('.clip').count(),1);
  // sound only
  await p.click('#export');await p.selectOption('#fmt','m4a');await p.click('#dlgExport [value=go]');await p.waitForSelector('#dlgDone[open]',{timeout:30000});const snd=await down(()=>p.click('#save'));await p.click('#dlgDone form button');
  assert.deepEqual(JSON.parse(x('ffprobe',['-v','error','-show_entries','stream=codec_name','-of','json',snd])).streams.map(s=>s.codec_name),['aac']);
  const loud=(a,z)=>+spawnSync('ffmpeg',['-i',snd,'-af',`atrim=${a}:${z},volumedetect`,'-f','null','-']).stderr.toString().match(/max_volume: (\S+)/)[1];assert(loud(.1,.8)<-50&&loud(3.2,3.8)>-30,`sound ${loud(.1,.8)} ${loud(3.2,3.8)}`);
  // subtitles in and out, lanes, markers, voice, frame
  await menu('fresh');await p.click('#dlgNew [value=go]');await p.setInputFiles('#subFile',f('s.srt'));await p.waitForFunction(()=>document.querySelectorAll('.clip').length===2);
  await p.click('#export');await p.selectOption('#fmt','srt');const out=fs.readFileSync(await down(()=>p.click('#dlgExport [value=go]')),'utf8');assert.equal(out,'1\n00:00:00,500 --> 00:00:01,250\nHello\nthere\n\n2\n00:00:01,500 --> 00:00:02,000\nBye\n');
  await p.click('#laneV');await p.click('#laneA');assert.equal(await p.locator('.lane').count(),7);await key('m');assert.equal(await p.locator('#ruler b').count(),1);await key('ArrowDown');assert.match(await p.textContent('#clock'),/^0:00\.15/);
  await pane('sound');await p.click('#voice');await wait(900);await p.click('#voice');await p.waitForFunction(()=>document.querySelectorAll('.clip').length===3);
  const pic=await down(()=>menu('still'));assert.equal(fs.readFileSync(pic).readUInt32BE(16),1920);
  await wait(300);await p.reload();await p.waitForFunction(()=>document.querySelectorAll('.lane').length===7&&document.querySelectorAll('.clip').length===3);
  if(process.env.SHOT){await p.locator('.clip').first().click();await p.screenshot({path:process.env.SHOT+'tools.png'})}
  assert.deepEqual(errs,[]);console.log('ok tools');await b.close();fs.rmSync(d,{recursive:true})
})().catch(e=>{console.error(e);process.exit(1)});
