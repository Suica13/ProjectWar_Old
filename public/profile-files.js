import {validAvatar} from './player-avatar.js';
// Browser HTML uses an explicitly chosen folder; keep the handle across launches.
let directory=null,db=null,queue=Promise.resolve(),ready=false;
const filename='ProjectWar-profile.json';
const notice=text=>{const e=document.getElementById('menuNotice');if(e)e.textContent=text;};
async function readFile(dir,name){try{return await(await(await dir.getFileHandle(name)).getFile()).text();}catch(e){if(e.name==='NotFoundError')return null;throw e;}}
async function writeFile(dir,name,text){const stream=await(await dir.getFileHandle(name,{create:true})).createWritable();try{await stream.write(text);await stream.close();}catch(e){await stream.abort().catch(()=>{});throw e;}}
async function remember(dir){if(!db)throw Error('IndexedDB unavailable');return new Promise((resolve,reject)=>{const t=db.transaction('handles','readwrite');t.objectStore('handles').put(dir,'profile');t.oncomplete=resolve;t.onerror=()=>reject(t.error);});}
export const profileFiles={restored:null,
 rejectRestore(){ready=false;},
 async initialize(){
  if(typeof indexedDB==='undefined')return;
  try{db=await new Promise((resolve,reject)=>{const q=indexedDB.open('ProjectWar-files',1);q.onupgradeneeded=()=>q.result.createObjectStore('handles');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
   directory=await new Promise((resolve,reject)=>{const q=db.transaction('handles').objectStore('handles').get('profile');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
   if(directory&&await directory.queryPermission({mode:'readwrite'})==='granted'){this.restored=await readFile(directory,filename);const record=JSON.parse(this.restored||'null');if(record?.version===1&&typeof record.playerId==='string'&&record.playerId.trim())localStorage.setItem('projectwar-player-id',record.playerId.slice(0,24));if(record?.playerAvatar)localStorage.setItem('projectwar-player-avatar',validAvatar(record.playerAvatar));ready=true;}
  }catch(e){notice('\u5b58\u6863\u6587\u4ef6\u5939\u672a\u8bfb\u53d6: '+e.message);}
 },
 save(profile){if(!directory||!ready)return;const text=JSON.stringify({...profile,playerAvatar:localStorage.getItem('projectwar-player-avatar')||'',playerId:localStorage.getItem('projectwar-player-id')||''},null,2);queue=queue.catch(()=>{}).then(async()=>{const old=await readFile(directory,filename);if(old)await writeFile(directory,filename+'.bak',old);await writeFile(directory,filename,text);}).catch(e=>notice('\u6587\u4ef6\u5b58\u6863\u5931\u8d25: '+e.message));return queue;},
 mount(base,validate){
  const host=document.getElementById('settingsStorage')||document.getElementById('audioSettings');if(!host||document.getElementById('profileDirectory'))return;
  const button=document.createElement('button');button.id='profileDirectory';
  const label=()=>button.textContent=directory?'\u5b58\u6863\u6587\u4ef6\u5939: '+directory.name+(ready?'':' (\u70b9\u51fb\u6388\u6743)'):'\u9009\u62e9\u5b58\u6863\u6587\u4ef6\u5939';label();
  button.onclick=async()=>{try{
   if(!globalThis.showDirectoryPicker)throw Error('\u8bf7\u4f7f\u7528 Edge / Chrome \u7684\u6587\u4ef6\u5939\u5b58\u6863\u529f\u80fd');
   await queue;
   const chosen=directory&&!ready?directory:await showDirectoryPicker({id:'projectwar-profile',mode:'readwrite'});
   if(await chosen.requestPermission({mode:'readwrite'})!=='granted')return;
   let raw=await readFile(chosen,filename),profile=null;
   if(raw){try{profile=validate(JSON.parse(raw));}catch(error){const backup=await readFile(chosen,filename+'.bak');if(!backup)throw error;profile=validate(JSON.parse(backup));raw=backup;}}
   await remember(chosen);directory=chosen;ready=true;
   if(profile){const record=JSON.parse(raw);if(record.playerAvatar){localStorage.setItem('projectwar-player-avatar',validAvatar(record.playerAvatar));window.dispatchEvent(new Event('player-avatar-restored'));}const playerId=JSON.parse(raw).playerId;if(typeof playerId==='string'&&playerId.trim()){localStorage.setItem('projectwar-player-id',playerId.slice(0,24));const input=document.getElementById('pilotName');if(input)input.value=playerId.slice(0,24);}
    base.profile=profile;localStorage.setItem('projectwar-profile',JSON.stringify(profile));base.actions.loadout(profile);base.render();}
   else await this.save(base.profile);
   label();notice('\u5b58\u6863\u6587\u4ef6\u5939: '+directory.name);
  }catch(e){if(e.name!=='AbortError')notice(e.message);}};
  host.after(button);
 }
};
await profileFiles.initialize();
