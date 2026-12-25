// Real-browser check: import, edit, reload, export. Needs playwright and ffmpeg. Run: node test.js
const {chromium}=require('playwright'),{execFileSync:x,spawnSync}=require('child_process'),assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
(async()=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'snip-')),f=n=>path.join(d,n);
  const ff=(...a)=>x('ffmpeg',['-v','error','-y',...a]);
  ff('-f','lavfi','-i','testsrc=s=640x360:r=30:d=4','-f','lavfi','-i','sine=440:d=4','-c:v','libvpx','-b:v','1M','-c:a','libopus',f('a.webm'));
  ff('-f','lavfi','-i','color=0x00d000:s=640x360:r=30:d=3,drawbox=x=270:y=130:w=100:h=100:color=red:t=fill','-c:v','libvpx','-b:v','1M',f('green.webm'));
  ff('-f','lavfi','-i','color=black:s=640x360:r=30:d=1.5','-f','lavfi','-i','color=white:s=100x100:r=30:d=1.5','-filter_complex','overlay=x=20+n*12:y=130','-c:v','libx264','-pix_fmt','yuv420p',f('move.mp4'));
  fs.writeFileSync(f('bad.mp4'),'nope');
  const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']}),p=await (await b.newContext({viewport:{width:1440,height:900},acceptDownloads:true})).newPage(),errs=[];
  p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
  const clips=()=>p.locator('.clip').count(),px=(x,y)=>p.evaluate(([x,y])=>{const c=document.getElementById('cv');return[...c.getContext('2d').getImageData(x*c.width,y*c.height,1,1).data]},[x,y]);
  // sections open, no hover help: test-look.js checks those
  await p.addInitScript(()=>{localStorage.snipPrefs||='{"hub":false,"fold":false,"trial":false,"tips":false}'});
  await p.goto('file://'+path.join(__dirname,'ui/index.html'));
  await p.waitForFunction(()=>document.querySelectorAll('.clip').length===3&&!document.body.matches('.boot'));
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'1.png'});
  await p.click('#more');await p.click('#fresh');await p.waitForFunction(()=>!document.querySelector('.clip'));
  await p.setInputFiles('#file',[f('a.webm'),f('bad.mp4')]);
  await p.waitForFunction(()=>document.querySelectorAll('.clip').length===1);
  assert.match(await p.textContent('#toast'),/Cannot read bad.mp4/);
  // split at 1 s, undo, redo, ripple delete
  await p.keyboard.press('Shift+ArrowRight');await p.keyboard.press('s');assert.equal(await clips(),2);
  await p.click('#undo');assert.equal(await clips(),1);await p.click('#redo');assert.equal(await clips(),2);
  await p.locator('.clip').first().click();await p.keyboard.press('Shift+Delete');
  assert.match(await p.textContent('#clock'),/\/ 0:03\.00/);
  // green screen on the overlay lane
  await p.setInputFiles('#file',f('green.webm'));await p.waitForFunction(()=>document.querySelectorAll('.m').length===2);
  await p.locator('.add').nth(1).dragTo(p.locator('.lane').nth(1),{targetPosition:{x:2,y:20}});
  await p.click('#home');await p.keyboard.press('Shift+ArrowRight');await p.waitForFunction(()=>{const c=document.getElementById('cv'),d=c.getContext('2d').getImageData(.05*c.width,.5*c.height,1,1).data;return d[1]>170&&d[0]<60},null,{timeout:8000}).catch(()=>{});
  let c=await px(.05,.5);assert(c[1]>170&&c[0]<60&&c[2]<60,'green shown '+c);
  await p.click('#props nav button:text-is("Colour")');await p.check('#p-key');await p.waitForTimeout(400);
  c=await px(.05,.5);assert(!(c[1]>170&&c[0]<60&&c[2]<60),'green removed '+c);c=await px(.5,.5);assert(c[0]>180&&c[1]<80,'red kept '+c);
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'2.png'});
  // reload restores
  await p.waitForTimeout(300);await p.reload();await p.waitForFunction(()=>document.querySelectorAll('.clip').length===2);
  await p.waitForTimeout(1000);
  const save=async()=>{await p.click('#export');await p.selectOption('#res','720');await p.click('#dlgExport [value=go]');
    await p.waitForFunction(()=>document.querySelector('#dlgDone[open]')||/failed/.test(document.getElementById('toast').textContent),null,{timeout:90000});assert.equal(await p.locator('#dlgDone[open]').count(),1,await p.textContent('#toast'));
    const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#save')]);assert.equal(dl.suggestedFilename(),'my-video.mp4');const o=f(`out${n++}.mp4`);await dl.saveAs(o);await p.click('#dlgDone form button');return o};let n=0;
  const probe=o=>JSON.parse(x('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames,duration','-of','json',o])).streams;
  const stat=(o,k)=>+spawnSync('ffmpeg',['-i',o,'-af','atrim=0.5:1.5,astats=metadata=0','-f','null','-']).stderr.toString().match(new RegExp(k+': (\\S+)'))[1];
  const set=(id,v)=>p.evaluate(([id,v])=>{const e=document.getElementById(id);e.value=v;for(const x of['input','change'])e.dispatchEvent(new Event(x,{bubbles:true}))},[id,v]);
  const fresh=async(...files)=>{await p.click('#more');await p.click('#fresh');await p.waitForFunction(()=>!document.querySelector('.clip'));await p.setInputFiles('#file',files);await p.waitForSelector('.clip')};
  const out=await save(),[v,a]=probe(out);
  assert.deepEqual([v.codec_name,v.width,v.height,v.nb_read_frames,a.codec_name],['h264',1280,720,'90','aac']);
  assert(Math.abs(a.duration-3)<.1,'sound length '+a.duration);assert(stat(out,'Peak level dB')>-30,'has sound');
  // double speed: half the length, same pitch (440 Hz crosses zero 880 times a second)
  await fresh(f('a.webm'));await p.locator('.clip').click();await set('p-speed','2');
  const quick=await save(),[qv]=probe(quick);assert.equal(qv.nb_read_frames,'60');const hz=stat(quick,'Zero crossings rate')*48000/2;assert(Math.abs(hz-440)<15,'pitch '+hz);
  // motion blur smears the edges of a box that moves 12 pixels a frame, and leaves its background alone
  await fresh(f('move.mp4'));
  const soft=o=>{const row=x('ffmpeg',['-v','error','-ss','0.5','-i',o,'-frames:v','1','-vf','format=gray,crop=1280:1:0:360','-f','rawvideo','-']);return[row.filter(b=>b>50&&b<205).length,row.filter(b=>b<=50).length]};
  const [sharp]=soft(await save());await p.locator('.clip').click();await set('p-mb','1');const [smear,dark]=soft(await save());assert(smear>sharp+12&&dark>700,`blur ${sharp} ${smear} ${dark}`);
  // averaging must not shift colours: a flat area looks the same with and without blur
  await p.locator('.clip').click();await set('p-exp','-0.7');await set('p-scale','3');await set('p-x','1');await p.keyboard.press('Home');await p.waitForTimeout(400);const flat0=await px(.5,.5);await set('p-motion','float');await p.keyboard.press('ArrowRight');await p.waitForTimeout(400);const flat1=await px(.5,.5);assert(flat0[0]>100&&Math.abs(flat0[0]-flat1[0])<3,`colour ${flat0} ${flat1}`);
  for(const[k,v]of[['exp','0'],['scale','1'],['x','0'],['motion','none']])await set('p-'+k,v);
  // every transition, movement and effect draws something
  await p.click('#home');await p.keyboard.press('Shift+ArrowRight');await p.locator('.clip').click();await set('p-fi','2');
  const names=await p.evaluate(()=>['tin','motion'].map(i=>[i,[...document.getElementById('p-'+i).options].map(o=>o.value)]));
  const lit=()=>p.evaluate(()=>{const c=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=0;i<c.length;i+=400)n+=c[i]>20;return n});
  for(const[id,list]of names){for(const o of list){await set('p-'+id,o);assert(await lit()>5,id+' '+o)}await set('p-'+id,list[0])}
  for(const k of['glow','sharp','grain','rgb','glitch','pix','scan','zblur','hue']){await set('p-'+k,'0.6');assert(await lit()>5,k);if(k!=='hue')await set('p-'+k,'0')}
  if(process.env.SHOT){ff('-ss','1','-i',out,'-frames:v','1',process.env.SHOT+'3.png');for(const w of[720,390]){await p.setViewportSize({width:w,height:900});await p.waitForTimeout(300);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll '+w);await p.screenshot({path:process.env.SHOT+w+'.png'})}}
  assert.deepEqual(errs,[]);console.log('ok',{sharp,smear,hz});
  await b.close();process.env.KEEP?console.log(d):fs.rmSync(d,{recursive:true})
})().catch(e=>{console.error(e);process.exit(1)});
