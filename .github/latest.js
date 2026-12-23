// Writes the update list the app reads. Usage: node latest.js v1.2.3 <folder with .sig files>
const fs=require('fs'),[,,tag,dir]=process.argv,platforms={};
for(const f of fs.readdirSync(dir)){
  const name=f.replace(/\.sig$/,''),keys=/\.app\.tar\.gz$/.test(name)?['darwin-aarch64','darwin-x86_64']:/-setup\.exe$/.test(name)?['windows-x86_64']:/\.AppImage$/.test(name)?['linux-x86_64']:[];
  for(const k of keys)platforms[k]={signature:fs.readFileSync(`${dir}/${f}`,'utf8').trim(),url:`https://github.com/${process.env.GH_REPO}/releases/download/${tag}/${name}`};
}
if(!platforms['windows-x86_64']||!platforms['linux-x86_64'])throw Error('missing update files: '+Object.keys(platforms));
console.log(JSON.stringify({version:tag.slice(1),platforms},null,2));
