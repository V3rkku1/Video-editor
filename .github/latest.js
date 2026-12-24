// Writes the update list the app reads. Usage: node latest.js v1.2.3 <folder with the .sig file>
const fs=require('fs'),[,,tag,dir]=process.argv,f=fs.readdirSync(dir).find(f=>f.endsWith('-setup.exe.sig'));
if(!f)throw Error('missing the signature of the setup file');
console.log(JSON.stringify({version:tag.slice(1),platforms:{'windows-x86_64':{signature:fs.readFileSync(`${dir}/${f}`,'utf8').trim(),url:`https://github.com/${process.env.GH_REPO}/releases/download/${tag}/${f.slice(0,-4)}`}}},null,2));
