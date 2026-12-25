// Real-browser check of the first start, hover help, trying things out, folded settings and the Settings page. Run: node test-look.js
const {chromium}=require('playwright'),assert=require('assert'),path=require('path');
(async()=>{
  const b=await chromium.launch(),p=await(await b.newContext({viewport:{width:1400,height:880}})).newPage(),errs=[],wait=ms=>p.waitForTimeout(ms),shot=async n=>process.env.SHOT&&p.screenshot({path:process.env.SHOT+n+'.png'});
  p.setDefaultTimeout(8000);p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
  const sum=()=>p.evaluate(()=>{const d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let h=0;for(let i=0;i<d.length;i+=4)h=(h*31+d[i]+d[i+1]*3+d[i+2]*7)|0;return h}),clips=()=>p.locator('.clip').count(),tip=()=>p.locator('#tip:popover-open').textContent({timeout:4000});
  await p.goto('file://'+path.join(__dirname,'ui/index.html'));await p.waitForSelector('body.athub .pj');await wait(300);await shot('look-hub');await p.evaluate(()=>setLevel('full'));
  assert.equal(await p.locator('#find').isVisible(),false);await p.click('.pj .go');assert.equal(await clips(),3,'the example opens');assert.equal(await p.locator('#hub').isVisible(),false);
  // every button in the library is explained
  assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('.pane button:not(.add,.rm,[data-emoji],[data-game]),#rail button,#menu button')].filter(b=>!HELP[b.id]&&!['p','do','hit','look','fx','tr','title','temp','shape','part'].some(k=>HELP[k+':'+b.dataset[k]])&&!b.dataset.sfx&&!b.closest('.m,#presets')).map(b=>b.textContent||b.id)),[],'no help for');
  await p.click('.clip.image, .clip.video');await p.click('#rail [data-p=looks]');await wait(300);const before=await sum();
  // pointing at a look shows it, leaving takes it away, nothing is added to undo
  const undo=await p.locator('#undo').isDisabled();await p.hover('[data-look=Mono]');await wait(700);assert(await p.locator('#trying').isVisible(),'trying');assert.notEqual(await sum(),before);assert((await tip()).includes('Black and white'));await shot('look-try');
  await p.hover('#ruler');await wait(300);assert.equal(await sum(),before,'taken away');assert.equal(await p.locator('#undo').isDisabled(),undo);assert.equal(await p.locator('#trying').isVisible(),false);
  for(const[t,s]of[['trans','[data-tr=iris]'],['titles','[data-title=Karaoke]'],['montage','[data-hit=grey]']]){if(t==='trans')await p.click('#part [data-p=trans]');else await p.click(`#rail [data-p=${t}]`);await p.hover(s);await wait(800);assert(await p.locator('#trying').isVisible(),t);await shot('look-'+t);await p.hover('#ruler');await wait(300);assert.equal(await sum(),before,t+' taken away');assert.equal(await clips(),3)}
  // a click still adds it, once
  await p.click('#rail [data-p=titles]');await p.hover('[data-title=Title]');await wait(500);await p.click('[data-title=Title]');await wait(200);assert.equal(await clips(),4);await p.click('#undo');assert.equal(await clips(),3);
  // rare settings are folded, open on click, stay open, and show a dot once changed
  await p.locator('.clip.image, .clip.video').first().click();const crop=()=>p.locator('#p-cl').isVisible();assert.equal(await crop(),false);await p.click('.fold:text-is("Crop")');assert(await crop());await shot('look-fold');
  await p.evaluate(()=>{const e=document.getElementById('p-cl');e.value=.2;for(const x of['input','change'])e.dispatchEvent(new Event(x,{bubbles:true}))});assert(await crop());assert.equal(await p.locator('.fold i').count(),1);
  // search finds a tool by what it does and opens a folded setting
  await p.keyboard.press('Control+k');await p.fill('#findBox','looks tiny');await wait(100);await p.fill('#findBox','tiny');assert((await p.textContent('#findList')).includes('Tilt blur'));await p.fill('#findBox','green screen');await shot('look-find');for(let i=0;i<2;i++)await p.keyboard.press('Escape');
  // settings page
  await p.click('#more');await p.click('#settings');await wait(300);await shot('look-set');await p.fill('#setFind','picture length');assert.equal(await p.locator('.set:visible').count(),1);await p.fill('#p-photo','7');await p.press('#p-photo','Tab');await p.fill('#setFind','');await p.click('[data-c="#3d9bff"]');await p.click('#setX');
  await wait(300);await p.reload();await p.waitForSelector('.pj');const kept=await p.evaluate(()=>[JSON.parse(localStorage.snipPrefs).photo,getComputedStyle(document.documentElement).getPropertyValue('--sel').trim()]);assert.deepEqual(kept,[7,'#3d9bff']);
  // layout: row height, swapped panels, dragged and reset width, own colour, icons only; all kept, and Reset puts them back
  const enter=async()=>{await p.click('.pj .go');await p.waitForSelector('.clip.image')};await enter();const box=s=>p.locator(s).first().boundingBox(),near=(a,b,m)=>assert(Math.abs(a-b)<3,`${m}: ${a}, not ${b}`),open=async()=>{await p.evaluate(()=>document.getElementById('settings').click());await wait(100)};
  const w0=(await box('#bin')).width,pull=async(s,d)=>{const g=await box(s);await p.mouse.move(g.x+3,g.y+100);await p.mouse.down();await p.mouse.move(g.x+3+d,g.y+100,{steps:4});await p.mouse.up()};
  await pull('#binGrip',60);near((await box('#bin')).width,w0+60,'wider');await p.dblclick('#binGrip');near((await box('#bin')).width,w0,'width reset');
  await open();await p.selectOption('#p-rows','72');await p.check('#p-flip');await p.uncheck('#p-labels');await p.fill('#ownAccent','#00ccaa');await p.click('#setX');
  assert.deepEqual([(await box('.lane')).height,(await box('.clip')).height,await p.evaluate(()=>document.querySelector('.clip.image canvas').height)],[72,72,72]);assert((await box('#bin')).x>(await box('#props')).x,'swapped');
  await pull('#binGrip',-60);near((await box('#bin')).width,w0+60,'wider when swapped');await shot('look-layout');
  await wait(300);await p.reload();await enter();near((await box('#bin')).width,w0+60,'width kept');assert((await box('#bin')).x>(await box('#props')).x);assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--sel').trim()),'#00ccaa');
  await open();const h0=(await box('header')).height;await p.selectOption('#p-space','roomy');assert((await box('header')).height>h0,'roomy');await p.click('#setReset');await p.click('#setX');near((await box('#bin')).width,w0,'all reset');near((await box('.lane')).height,36,'rows reset');assert((await box('#bin')).x<(await box('#props')).x);
  // lighter picture while playing: half when asked, by itself when too slow, never with Full; always the same size on screen and full again when stopped
  const high=()=>p.evaluate(()=>cv.height),pref=async v=>{await open();await p.selectOption('#p-preview',v);await p.click('#setX')},tap=i=>p.evaluate(i=>document.getElementById(i).click(),i),play=async()=>{await tap('home');await tap('play')},stop=async()=>{await tap('play');await wait(300)};
  await p.click('#home');await wait(200);const still=await sum(),wide=(await box('#cv')).width;await pref('half');await play();assert.equal(await high(),360,'half');near((await box('#cv')).width,wide,'same on screen');await stop();assert.equal(await high(),720);await p.click('#home');await wait(300);assert.equal(await sum(),still,'full when stopped');
  await p.click('.clip.image');await p.click('#rail [data-p=looks]');await p.click('#part [data-p=effects]');await p.click('[data-fx=lens]');
  await pref('full');await play();await wait(2500);assert.equal(await high(),720,'full stays');await stop();await pref('auto');await play();await p.waitForFunction(()=>cv.height<720,null,{timeout:20000});await stop();assert.equal(await high(),720);
  assert.deepEqual(errs,[]);console.log('ok look');await b.close()
})().catch(e=>{console.error(e);process.exit(1)});
