import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {execFileSync} from 'node:child_process';
const root=path.resolve(import.meta.dirname,'..'),version=JSON.parse(fs.readFileSync(path.join(root,'package.json'))).version;
execFileSync(process.execPath,['tools/package-windows.mjs','ProjectWar-Server-13450'],{cwd:root,stdio:'inherit'});
const dest=path.join(root,'build','v'+version);fs.mkdirSync(dest,{recursive:true});
for(const name of ['ProjectWar-Client','ProjectWar-Server-13450'])fs.cpSync(path.join(root,'build',name),path.join(dest,name),{recursive:true});
const files=[];function scan(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,e.name);if(e.isDirectory())scan(file);else if(!['manifest.json','SHA256SUMS.txt'].includes(e.name)){const bytes=fs.readFileSync(file);files.push({path:path.relative(dest,file).replaceAll('\\','/'),size:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});}}}scan(dest);files.sort((a,b)=>a.path.localeCompare(b.path));
fs.writeFileSync(path.join(dest,'manifest.json'),JSON.stringify({version,platforms:['standalone-html','windows-server-x64'],files},null,2)+'\n');fs.writeFileSync(path.join(dest,'SHA256SUMS.txt'),files.map(f=>`${f.sha256}  ${f.path}`).join('\n')+'\n');console.log(`Release ${version}: ${files.length} files in ${dest}`);
