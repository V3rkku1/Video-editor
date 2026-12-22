// Real-browser check: import, edit, reload, export. Needs playwright and ffmpeg. Run: node test.js
const {chromium}=require('playwright'),{execFileSync:x}=require('child_process'),assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
(async()=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'snip-')),f=n=>path.join(d,n);
  const ff=(...a)=>x('ffmpeg',['-v','error','-y',...a]);
  ff('-f','lavfi','-i','testsrc=s=640x360:r=30:d=4','-f','lavfi','-i','sine=440:d=4','-c:v','libvpx','-b:v','1M','-c:a','libopus',f('a.webm'));
  ff('-f','lavfi','-i','color=0x00d000:s=640x360:r=30:d=3,drawbox=x=270:y=130:w=100:h=100:color=red:t=fill','-c:v','libvpx','-b:v','1M',f('green.webm'));
  fs.writeFileSync(f('bad.mp4'),'nope');
  const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']}),p=await (await b.newContext({viewport:{width:1440,height:900},acceptDownloads:true})).newPage(),errs=[];
  p.on('pageerror',e=>errs.push(e.message));
  const clips=()=>p.locator('.clip').count(),px=(x,y)=>p.evaluate(([x,y])=>{const c=document.getElementById('cv');return[...c.getContext('2d').getImageData(x*c.width,y*c.height,1,1).data]},[x,y]);
  await p.goto('file://'+path.join(__dirname,'ui/index.html'));
  await p.waitForFunction(()=>document.querySelectorAll('.clip').length===3);
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'1.png'});
  await p.click('#fresh');await p.click('#dlgNew [value=go]');await p.waitForFunction(()=>!document.querySelector('.clip'));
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
  await p.click('#home');await p.keyboard.press('Shift+ArrowRight');await p.waitForTimeout(700);
  let c=await px(.05,.5);assert(c[1]>170&&c[0]<60&&c[2]<60,'green shown '+c);
  await p.check('#p-key');await p.waitForTimeout(400);
  c=await px(.05,.5);assert(!(c[1]>170&&c[0]<60&&c[2]<60),'green removed '+c);c=await px(.5,.5);assert(c[0]>180&&c[1]<80,'red kept '+c);
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'2.png'});
  // reload restores
  await p.waitForTimeout(300);await p.reload();await p.waitForFunction(()=>document.querySelectorAll('.clip').length===2);
  await p.waitForTimeout(1000);
  await p.click('#export');await p.selectOption('#res','720');await p.click('#dlgExport [value=go]');
  await p.waitForSelector('#dlgDone[open]',{timeout:60000});
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#save')]);const out=f(dl.suggestedFilename());await dl.saveAs(out);
  const info=JSON.parse(x('ffprobe',['-v','error','-count_packets','-show_entries','stream=codec_type,width,height,nb_read_packets','-of','json',out])).streams;
  const v=info.find(s=>s.codec_type==='video');assert.equal(v.width+'x'+v.height,'1280x720');
  const pts=x('ffprobe',['-v','error','-select_streams','v','-show_entries','packet=pts_time','-of','csv=p=0',out]).toString().trim().split('\n').map(parseFloat);
  assert(Math.abs(pts.at(-1)-3)<.4,'length '+pts.at(-1));
  const vol=require('child_process').spawnSync('ffmpeg',['-i',out,'-af','volumedetect','-f','null','-']).stderr.toString();
  assert(+vol.match(/max_volume: (\S+)/)[1]>-40,'has sound');
  if(process.env.SHOT){ff('-ss','1','-i',out,'-frames:v','1',process.env.SHOT+'3.png');await p.click('#dlgDone form button');for(const w of[720,390]){await p.setViewportSize({width:w,height:900});await p.waitForTimeout(300);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll '+w);await p.screenshot({path:process.env.SHOT+w+'.png'})}}
  assert.deepEqual(errs,[]);console.log('ok',{file:path.basename(out),packets:v.nb_read_packets,length:pts.at(-1)});
  await b.close();fs.rmSync(d,{recursive:true})
})().catch(e=>{console.error(e);process.exit(1)});
