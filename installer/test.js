// Windows only: clicks through the real installer, then exports a video in the installed app.
// Needs playwright-core. Run: node installer/test.js <installer.exe>
const {chromium}=require('playwright-core'),{spawn,execFileSync:x}=require('child_process'),assert=require('assert'),fs=require('fs'),path=require('path');
const dir=path.join(process.env.LOCALAPPDATA,'Snip'),wait=ms=>new Promise(r=>setTimeout(r,ms));
// The ports come from the WebView2 policy that build.yml sets: programs run as administrator ignore the environment variable
const page=async(title,port)=>{let why;for(let i=0;i<60;i++){try{const b=await chromium.connectOverCDP('http://127.0.0.1:'+port),p=b.contexts()[0].pages()[0];if(p&&await p.title()===title)return p;why='page is '+p?.url();await b.close()}catch(e){why=e.message}await wait(1000)}throw Error(`no window: ${title}, ${why}`)};
const shot=async(p,n)=>fs.writeFileSync(n+'.jpg',await p.screenshot({type:'jpeg',quality:60}));
(async()=>{
  const start=Date.now(),run=spawn(path.resolve(process.argv[2]),{stdio:'inherit'});run.on('exit',c=>console.log('installer closed with',c));
  let p=await page('Install Snip',9222);await p.waitForFunction(()=>document.getElementById('dir').textContent.includes('Snip'));await shot(p,'win1');
  await p.click('#go');await p.waitForFunction(()=>document.getElementById('title').textContent!=='Installing',null,{timeout:120000});await shot(p,'win2');assert.equal(await p.textContent('#title'),'Snip is ready',await p.textContent('#text'));
  for(const f of ['snip.exe','uninstall.exe'])assert(fs.existsSync(path.join(dir,f)),f);
  const desktop=x('powershell',['-NoProfile','-Command','[Environment]::GetFolderPath("Desktop")']).toString().trim(),menu=path.join(process.env.APPDATA,'Microsoft/Windows/Start Menu/Programs');
  assert(fs.existsSync(path.join(desktop,'Snip.lnk')),'desktop shortcut');assert(fs.readdirSync(menu,{recursive:true}).some(f=>/Snip\.lnk$/.test(f)),'start menu');
  await p.click('#go').catch(()=>{});p=await page('Snip video editor',9223);await p.waitForSelector('.pj .go');await shot(p,'win3');
  // a hidden window has no main window handle
  assert.equal(x('powershell',['-NoProfile','-Command','(Get-Process snip).MainWindowHandle -ne 0']).toString().trim(),'True','window is shown');assert.equal(await p.locator('body>.win button').count(),3);
  assert(Array.isArray(await p.evaluate(async()=>JSON.parse(new TextDecoder().decode(await __TAURI__.core.invoke('plugin',new Uint8Array([13,0,0,0,...new TextEncoder().encode('{"do":"list"}')])))))),'plug-in helper starts');
  await p.click('.pj .go');
  // the picture is drawn, and an export works with the codecs Windows has
  await p.waitForSelector('.clip');await p.click('#export');await p.selectOption('#res','720');await p.click('#dlgExport [value=go]');await p.waitForSelector('#dlgDone[open]',{timeout:180000});await wait(1500);await shot(p,'win4');
  console.log('video ready:',await p.evaluate(()=>{const v=document.querySelector('#dlgDone video');return{length:v.duration,width:v.videoWidth,error:v.error?.message,isolated:crossOriginIsolated}}),'after',Math.round((Date.now()-start)/1000),'s');
  x('taskkill',['/F','/IM','snip.exe']);await wait(1500);
  // removing works too, and leaves nothing
  x(path.join(dir,'uninstall.exe'),['/S']);for(let i=0;i<30&&fs.existsSync(path.join(dir,'snip.exe'));i++)await wait(1000);assert(!fs.existsSync(path.join(dir,'snip.exe')),'uninstalled');
  console.log('ok installer');process.exit()
})().catch(e=>{console.error(e);process.exit(1)});
