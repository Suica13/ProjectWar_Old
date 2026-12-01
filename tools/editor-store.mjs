import {validateAnimation} from '../public/animation-editor-model.js';
import {createEquipmentVariant,assertVariantDeletion} from '../public/equipment-variants.js';
﻿import fs from 'node:fs';import path from 'node:path';import {createHash,randomBytes} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {readArmory,compileArmaments} from './build-armaments.mjs';
const revision=a=>createHash('sha256').update(JSON.stringify(a)).digest('hex');
export function editorStore(root,saveToken=randomBytes(32).toString('hex')){
 const directory=path.join(root,'data/armaments'),runtimeFile=path.join(root,'public/assets/rgm79.json'),token=saveToken;
 let pendingSave=Promise.resolve();
 return {
  data(){const armory=readArmory(directory);return{armory,revision:revision(armory),saveToken:token,saveEndpoint:'/editor-save',nativeConfigurations:JSON.parse(fs.readFileSync(path.join(directory,'native-configurations.json'),'utf8'))};},
  // A fresh worker reloads the entire compiler dependency graph on every save.
  // Queue transactions so revision checks and source writes remain serialized.
  saveFresh(body){
   const run=()=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./editor-save-worker.mjs',import.meta.url),{workerData:{root,token,body}});
    let settled=false;
    worker.once('message',message=>{settled=true;if(message.error)reject(Object.assign(Error(message.error),{status:message.status}));else resolve(message.result);});
    worker.once('error',reject);worker.once('exit',code=>{if(!settled)reject(Error('Editor save worker exited: '+code));});
   });
   const next=pendingSave.then(run);pendingSave=next.catch(()=>{});return next;
  },
  save(body){
   if(body.token!==token)throw Object.assign(Error('Invalid editor token'),{status:403});
   const old=readArmory(directory),stale=body.revision!==revision(old);
   if(stale){
    const conflicts=[];
    for(const section of ['units','weapons','shields'])for(const id of Object.keys(body.patch?.[section]||{})){
     if(!Object.hasOwn(body.base?.[section]||{},id)||JSON.stringify(body.base[section][id])!==JSON.stringify(old[section][id]??null))conflicts.push(section+'/'+id);
    }
    if(!body.base||conflicts.length)throw Object.assign(Error('\u9879\u76ee\u914d\u7f6e\u5df2\u66f4\u65b0\uff0c\u672c\u6b21\u8349\u7a3f\u5df2\u4fdd\u7559\u3002\u8bf7\u8bb0\u5f55\u4fee\u6539\u540e\u91cd\u65b0\u52a0\u8f7d\u7f16\u8f91\u5668\u3002'+(conflicts.length?' \u51b2\u7a81\u6761\u76ee: '+conflicts.join(', '):'')),{status:409});
   }
   const next=structuredClone(old),pending=[];
   for(const section of ['units','weapons','shields'])for(const[id,value]of Object.entries(body.patch?.[section]||{})){
    if(!/^[-\w@.]+$/.test(id)||id==='__proto__')throw Error('Invalid configuration ID');
    if(value===null){assertVariantDeletion(next,section,id);delete next[section][id];pending.push({file:path.join(directory,section,id+'.json'),remove:true});continue;}
    if(!Object.hasOwn(old[section],id)){createEquipmentVariant(old,section,value?.variantOf,id,value?.name);if(value.id!==id||(section==='weapons'&&value.weapon?.id!==id))throw Error('Variant ID mismatch');}
    else if(value?.variantOf!==old[section][id]?.variantOf)throw Error('Variant origin cannot be changed');
    next[section][id]=value;pending.push({file:path.join(directory,section,id+'.json'),value:JSON.stringify(value,null,2)+'\n'});
   }
   for(const c of Object.values(next.units))for(const key of ['hp','en','cost'])if(!Number.isFinite(c.attributes.stats[key])||c.attributes.stats[key]<0)throw Error('Invalid '+key);
   for(const c of Object.values(next.units))for(const clip of Object.values(c.attributes.animationOverrides||{}))validateAnimation(clip);
   const runtime=compileArmaments(JSON.parse(fs.readFileSync(runtimeFile,'utf8')),next);
   pending.push({file:runtimeFile,value:JSON.stringify(runtime,null,2)+'\n'});
   const written=[];try{for(const entry of pending){entry.previous=fs.existsSync(entry.file)?fs.readFileSync(entry.file):null;if(entry.remove){fs.unlinkSync(entry.file);written.push(entry);continue;}fs.writeFileSync(entry.file+'.editor-tmp',entry.value);fs.renameSync(entry.file+'.editor-tmp',entry.file);written.push(entry);}}
   catch(error){for(const entry of written.reverse())if(entry.previous===null)fs.rmSync(entry.file,{force:true});else fs.writeFileSync(entry.file,entry.previous);throw error;}
   finally{for(const entry of pending)fs.rmSync(entry.file+'.editor-tmp',{force:true});}
   return {revision:revision(readArmory(directory)),files:pending.length,...(stale?{armory:readArmory(directory)}:{})};
  }
 };
}
export async function handleEditorRequest(store,req,res){
 const respond=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 if(req.method!=='POST'){respond(405,{error:'POST required'});return;}
 if(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`){respond(403,{error:'Local editor origin required'});return;}
 try{let bytes=0,parts=[];for await(const part of req){bytes+=part.length;if(bytes>16*1024*1024)throw Error('Configuration too large');parts.push(part);}respond(200,await store.saveFresh(JSON.parse(Buffer.concat(parts).toString('utf8'))));}
 catch(error){respond(error.status||400,{error:error.message});}
}
