// Real-browser check of automatic subtitles with the real speech model. Needs playwright, ffmpeg, curl. Run: node test-speech.js
// The first run downloads 77 MB and a public-domain speech to ~/.cache/snip-test.
const {chromium}=require('playwright'),{execFileSync:x}=require('child_process'),assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),http=require('http');
const C=process.env.SNIP_CACHE||path.join(os.homedir(),'.cache/snip-test'),HF='https://huggingface.co/',type={'.html':'text/html','.js':'text/javascript','.wasm':'application/wasm'};
const get=(url,name)=>{const f=path.join(C,name);if(!fs.existsSync(f)){fs.mkdirSync(path.dirname(f),{recursive:true});x('curl',['-sfL','-o',f+'.part',HF+url]);fs.renameSync(f+'.part',f)}return f};
(async()=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'snip-')),f=n=>path.join(d,n),errs=[],ff=(...a)=>x('ffmpeg',['-v','error','-y',...a]);let asked=0,cut=true;
  const jfk=get('datasets/Xenova/transformers.js-docs/resolve/main/jfk.wav','jfk.wav');
  // 11 s of speech, 20 s of silence, the speech again: more than one stretch, with a gap between
  ff('-f','lavfi','-i','color=0x204060:s=640x360:r=10','-i',jfk,'-f','lavfi','-t','20','-i','anullsrc=r=48000:cl=mono','-i',jfk,'-filter_complex','[1]aformat=sample_rates=48000:channel_layouts=mono[a];[3]aformat=sample_rates=48000:channel_layouts=mono[b];[a][2][b]concat=n=3:v=0:a=1[o]','-map','0:v','-map','[o]','-shortest','-c:v','libx264','-pix_fmt','yuv420p','-b:a','128k',f('talk.mp4'));
  const rev=fs.readFileSync(path.join(__dirname,'ui/speech.js'),'utf8').match(/base:\{rev:'(\w+)'/)[1];
  const srv=http.createServer((q,s)=>{const u=q.url,m=u.match(/^\/models\/base\/([\w.]+?)(?:\.(\d)\.bin)?$/);let b;try{if(m){asked++;b=fs.readFileSync(get(`onnx-community/whisper-base_timestamped/resolve/${rev}/${m[2]?'onnx/':''}${m[1]}`,m[1]));if(m[2])b=b.subarray(m[2]*30e6,(+m[2]+1)*30e6)}else b=fs.readFileSync(path.join(__dirname,'ui',path.normalize(u)))}catch{s.statusCode=404;return s.end()}s.setHeader('content-type',type[path.extname(u)]||'application/octet-stream');s.setHeader('cross-origin-opener-policy','same-origin');s.setHeader('cross-origin-embedder-policy','require-corp');s.end(b)}).listen(0);await new Promise(r=>srv.once('listening',r));
  const b=await chromium.launch(),p=await(await b.newContext({viewport:{width:1440,height:900},acceptDownloads:true})).newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
  const pane=async q=>{await p.click(`#rail [data-p=${{shapes:'titles',words:'titles',effects:'looks',trans:'looks'}[q]||q}]`);const s=p.locator(`#part [data-p=${q}]`);if(await s.count())await s.click()};
  // sections open, no hover help: test-look.js checks those
  await p.addInitScript(()=>{localStorage.snipBeen=1;localStorage.snipPrefs||='{"fold":false,"trial":false,"tips":false}'});
  await p.goto(`http://localhost:${srv.address().port}/index.html`);await p.waitForFunction(()=>document.querySelectorAll('.clip').length===3);
  await p.click('#more');await p.click('#fresh');await p.click('#dlgNew [value=go]');await p.waitForFunction(()=>!document.querySelector('.clip'));
  await pane('titles');await p.click('#auto');assert((await p.textContent('#toast')).includes('Add a video'));
  await p.setInputFiles('#file',f('talk.mp4'));await p.waitForSelector('.clip.video');
  const go=async style=>{await p.click('#auto');await p.selectOption('#subStyle',style);await p.click('#dlgSubs [value=go]')},subs=()=>p.locator('.clip.text').evaluateAll(l=>l.map(e=>({text:e.textContent,at:parseFloat(e.style.left)/parseFloat(document.querySelector('.clip.video').style.width)*42})));
  // cancel leaves the timeline alone
  await go('Caption');await p.waitForFunction(()=>document.getElementById('busyTitle').textContent==='Listening',null,{timeout:60000});await p.click('#stopExport');await p.waitForFunction(()=>!document.getElementById('dlgBusy').open);assert.equal((await subs()).length,0);
  const before=asked;await go('Karaoke');await p.waitForFunction(()=>document.querySelectorAll('.clip.text').length,null,{timeout:80000});assert.equal(asked,before,'the model is kept after the first download');
  const l=await subs(),all=l.map(c=>c.text).join(' ').toLowerCase().replace(/[^a-z ]/g,'');assert.equal(all.split('what your country can do for you').length,3,all);assert(l.every(c=>c.text.length<28),JSON.stringify(l));
  const second=l.filter(c=>/and so/i.test(c.text))[1];assert(Math.abs(second.at-31.4)<.6,'second part starts at '+second.at);assert(!l.some(c=>c.at>12&&c.at<30.5),'nothing in the silence');
  // the lit word follows the real voice: "ask" at 3.7 s, a pause, "what" at 5.5 s
  const at=async s=>{await p.evaluate(s=>{const c=document.querySelector('.clip.video'),r=document.getElementById('ruler').getBoundingClientRect(),x=r.x+s/42*parseFloat(c.style.width);for(const t of['pointerdown','pointerup'])document.getElementById('ruler').dispatchEvent(new PointerEvent(t,{clientX:x,clientY:r.y+5,bubbles:true,pointerId:1}))},s);await p.waitForTimeout(400);return p.evaluate(()=>{const d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let x=0,n=0;for(let i=0;i<d.length;i+=4)if(d[i]>240&&d[i+1]>200&&d[i+2]<40){x+=i/4%cv.width;n++}return n?x/n/cv.width:0})};
  const a=await at(3.9),c=await at(5.6);assert(a>0&&c>a+.03,`lit word ${a} ${c}`);if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'subs.png'});
  // one undo removes them all; the style can be changed for all at once
  await p.keyboard.press('Control+z');assert.equal((await subs()).length,0);await p.keyboard.press('Control+Shift+z');assert.equal((await subs()).length,l.length);
  await p.locator('.clip.text').nth(1).click();await p.locator('.clip.text').nth(0).click({modifiers:['Shift']});assert((await p.textContent('#props')).includes('2 clips selected'));await p.locator('#p-text').fill('Corrected');assert.equal((await subs()).filter(c=>c.text==='Corrected').length,1,'only one text changes');
  assert.deepEqual(errs,[]);await pane('words');assert(await p.locator('#script span').count()>5,'words in Edit by text');console.log('ok speech',l.length,all.slice(0,60));await b.close();srv.close();fs.rmSync(d,{recursive:true})
})().catch(e=>{console.error(e);process.exit(1)});
