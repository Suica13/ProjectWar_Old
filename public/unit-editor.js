import {renderWeaponParameters} from './weapon-parameters.js';

import {compileArmaments} from './armament-compiler.js';
import {equipmentFor,weaponUsers} from './editor-model.js';
import {editFields} from './editor-fields.js';
import {clearUnitCache} from './catalog.js';
import {loadImages} from './skeleton.js';
import {assetUrl} from './assets.js';
let config=globalThis.ProjectWarPack?.editor||globalThis.ProjectWarEditor;
if(typeof location!=='undefined'&&!config&&!globalThis.ProjectWarPack&&['localhost','127.0.0.1'].includes(location.hostname)){try{const r=await fetch('/editor-data');if(r.ok)config=await r.json();}catch{}}
const storage='projectwar-unit-editor-committed-v1';
let saved=config?structuredClone(config.armory):null,draft,editing=false,directory=null;
if(config){try{const patch=JSON.parse(localStorage.getItem(storage));if(patch?.revision===config.revision){for(const s of ['units','weapons'])Object.assign(saved[s],patch[s]);if(globalThis.ProjectWarPack)globalThis.ProjectWarPack.data=compileArmaments(globalThis.ProjectWarPack.data,saved);}}catch{}}
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
const status=text=>{const e=document.getElementById('unitEditorStatus');if(e)e.textContent=text;};
function changed(a,b){return JSON.stringify(a)!==JSON.stringify(b);}
function checkValues(obj,path=''){for(const[k,v]of Object.entries(obj||{})){if(typeof v==='number'&&!Number.isFinite(v))throw Error('Invalid number '+path+k);if(v&&typeof v==='object')checkValues(v,path+k+'.');}}
export async function saveEditorFiles(root,next,old,runtime){
 const project=JSON.parse(await(await(await root.getFileHandle('package.json')).getFile()).text());if(project.name!=='projectwar')throw Error('\u8bf7\u9009\u62e9 ProjectWar \u9879\u76ee\u76ee\u5f55');
 const data=await root.getDirectoryHandle('data'),dir=await data.getDirectoryHandle('armaments'),pending=[];
 for(const section of ['units','weapons']){const sub=await dir.getDirectoryHandle(section);for(const[id,value]of Object.entries(next[section])){
  if(!changed(value,old[section][id]))continue;if(!/^[\w@.-]+$/.test(id))throw Error('Invalid ID '+id);
  let handle,previous=null;try{handle=await sub.getFileHandle(id+'.json');previous=await(await handle.getFile()).text();}catch(e){if(e.name!=='NotFoundError')throw e;handle=await sub.getFileHandle(id+'.json',{create:true});}
  pending.push({handle,previous,value:JSON.stringify(value,null,2)+'\n'});
 }}
 const pub=await root.getDirectoryHandle('public'),assets=await pub.getDirectoryHandle('assets'),handle=await assets.getFileHandle('rgm79.json');pending.push({handle,previous:await(await handle.getFile()).text(),value:JSON.stringify(runtime,null,2)+'\n'});
 const written=[];try{for(const p of pending){const stream=await p.handle.createWritable();try{await stream.write(p.value);await stream.close();written.push(p);}catch(e){await stream.abort().catch(()=>{});throw e;}}}catch(error){for(const p of written.reverse())if(p.previous!==null){const stream=await p.handle.createWritable();await stream.write(p.previous);await stream.close();}throw error;}
 return pending.length;
}
async function rememberedDirectory(value){
 if(!globalThis.indexedDB)return null;
 return new Promise(resolve=>{const request=indexedDB.open('projectwar-editor-directory',1);request.onupgradeneeded=()=>request.result.createObjectStore('handles');request.onerror=()=>resolve(null);request.onsuccess=()=>{const db=request.result,tx=db.transaction('handles',value?'readwrite':'readonly'),store=tx.objectStore('handles'),op=value?store.put(value,'source'):store.get('source');let result=null;op.onsuccess=()=>result=op.result;tx.oncomplete=()=>{db.close();resolve(result);};tx.onerror=()=>{db.close();resolve(null);};};});
}
if(config&&!config.saveEndpoint)directory=await rememberedDirectory();
async function projectDirectory(){
 if(directory){const options={mode:'readwrite'};if(await directory.queryPermission(options)==='granted'||await directory.requestPermission(options)==='granted')return directory;directory=null;}
 if(!globalThis.showDirectoryPicker)throw Error('Open the developer client through its local service to save directly.');
 directory=await showDirectoryPicker({mode:'readwrite',id:'projectwar-source'});return directory;
}
async function save(base,button){
 try{
  for(const input of document.querySelectorAll('#hangarContent input,#hangarContent textarea'))if(!input.checkValidity()){input.reportValidity();return;}
  checkValues(draft);for(const c of Object.values(draft.units))for(const key of ['hp','en','cost'])if(c.attributes.stats[key]<0)throw Error('Invalid '+key);
  const compiled=compileArmaments(base.data,draft);
  base.editorSaving=true;
  button.disabled=true;
  // Request file permission while the click still has user activation.
  if(!config.saveEndpoint)await projectDirectory();
  const newImages=await loadImages(compiled);
  if(config.saveEndpoint){
   const patch={};for(const section of ['units','weapons'])patch[section]=Object.fromEntries(Object.entries(draft[section]).filter(([id,value])=>changed(value,saved[section][id])));
   const response=await fetch(config.saveEndpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:config.saveToken,revision:config.revision,patch})});const result=await response.json();if(!response.ok)throw Error(result.error||'Save failed');
   config.revision=result.revision;config.armory=structuredClone(draft);
  }else{await saveEditorFiles(directory,draft,saved,compiled);await rememberedDirectory(directory);}
  const patch={revision:config.revision};for(const s of ['units','weapons'])patch[s]=Object.fromEntries(Object.entries(draft[s]).filter(([id,v])=>changed(v,config.armory[s][id])));
  try{localStorage.setItem(storage,JSON.stringify(patch));}catch{}
  saved=structuredClone(draft);editing=false;Object.assign(base.data,compiled);clearUnitCache(base.data);Object.assign(base.images,newImages);await base.actions.editorRefresh?.();base.render();status('\u5df2\u4fdd\u5b58\u5230\u9879\u76ee');
 }catch(e){directory=null;status(e.name==='AbortError'?'\u5df2\u53d6\u6d88\u4fdd\u5b58':e.message);}finally{base.editorSaving=false;button.disabled=false;}
}
function showUsers(key){const d=el('dialog',null,'editor-dialog');d.append(el('h2','\u4f7f\u7528\u6b64\u6b66\u5668\u7684\u5355\u4f4d'));for(const u of weaponUsers(draft,key))d.append(el('p',u.name+' / '+u.id));const close=el('button','\u5173\u95ed');close.onclick=()=>d.close();d.append(close);d.onclose=()=>d.remove();document.body.append(d);d.showModal();}
function addWeapon(base,rows){
 const d=el('dialog',null,'editor-dialog'),search=el('input'),list=el('div',null,'editor-library');search.placeholder='\u641c\u7d22\u6b66\u5668\u540d\u79f0 / ID';d.append(search,list);
 const render=()=>{list.replaceChildren();for(const[key,e]of Object.entries(draft.weapons)){
 if(e.mountType==='empty'||e.weapon.disabled||e.weapon.availability?.mergedInto||/_Fake$/.test(e.weapon.id)||e.mountType==='fixed'&&!e.compatibleUnits?.includes(base.profile.unit)||rows.some(r=>r.key===key)||!(e.name+' '+key).toLowerCase().includes(search.value.toLowerCase()))continue;
 const b=el('button',e.name+' / '+key);b.onclick=()=>{const role=e.mountType==='action'?'action':e.mountType==='fixed'?'secondary':'primary';rows.push({key,role,order:Math.max(0,...rows.filter(r=>r.role===role).map(r=>r.order))+1});d.close();base.customize();};list.append(b);
 }};search.oninput=render;render();const close=el('button','\u53d6\u6d88');close.onclick=()=>d.close();d.append(close);d.onclose=()=>d.remove();document.body.append(d);d.showModal();
}
export function mountUnitEditor(base){
 if(!config)return;
 const banner=document.querySelector('.custom-banner'),button=el('button',editing?'\u4fdd\u5b58':'\u7f16\u8f91');button.id='unitEditorToggle';button.type='button';banner.append(button);button.onclick=()=>{if(editing)save(base,button);else{draft=structuredClone(saved);editing=true;base.customize();}};
 const message=el('span',null,'unit-editor-status');message.id='unitEditorStatus';banner.append(message);
 const native=el('button','\u539f MOD \u6b66\u5668\u914d\u7f6e');native.id='nativeWeaponConfigurations';native.onclick=()=>{
  const d=el('dialog',null,'editor-dialog'),search=el('input'),list=el('div');search.placeholder='\u641c\u7d22\u6b66\u5668 / \u89e3\u9501\u6761\u4ef6';
  const render=()=>{list.replaceChildren();for(const[id,row]of Object.entries(config.nativeConfigurations?.[base.profile.unit]||{})){if(!JSON.stringify(row).toLowerCase().includes(search.value.toLowerCase())&&!id.toLowerCase().includes(search.value.toLowerCase()))continue;const detail=el('details');detail.append(el('summary',(row.configuration.name||row.configuration.sourceName||id)+' / '+id));const pre=el('pre',JSON.stringify(row,null,2));pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';detail.append(pre);list.append(detail);}};
  search.oninput=render;render();const close=el('button','\u5173\u95ed');close.onclick=()=>d.close();d.append(search,list,close);d.onclose=()=>d.remove();document.body.append(d);d.showModal();
 };banner.append(native);
 if(!editing)return;
 const cancel=el('button','\u53d6\u6d88');cancel.id='unitEditorCancel';cancel.onclick=()=>{editing=false;draft=null;base.customize();};banner.append(cancel);
 const c=draft.units[base.profile.unit],kit=base.profile.kit;c.kitEquipment??={};c.kitEquipment[kit]??=equipmentFor(draft,base.profile.unit,kit);const rows=c.kitEquipment[kit];
 const info=document.querySelector('.unit-info-body');info.replaceChildren();info.classList.add('editor-fields');document.querySelector('.unit-info-tabs').hidden=true;
 const flag=el('label','WIP'),check=el('input');check.id='unitWip';check.type='checkbox';check.checked=!!c.wip;check.onchange=()=>c.wip=check.checked;flag.append(check);info.append(flag);
 const labels={stats:'\u57fa\u7840\u6570\u636e',attackBonuses:'\u4f24\u5bb3\u52a0\u6210',defenses:'\u6297\u6027',shield:'\u76fe\u724c'};
 const general=el('details');general.append(el('summary','\u5355\u4f4d\u6807\u8bc6\u4e0e\u63a8\u8fdb'));const basics={};
 for(const key of Object.keys(c.attributes))if(c.attributes[key]===null||typeof c.attributes[key]!=='object')Object.defineProperty(basics,key,{enumerable:true,get:()=>c.attributes[key],set:v=>c.attributes[key]=v});
 editFields(basics,general,'attributes.');info.append(general);
 for(const[key,value]of Object.entries(c.attributes))if(value&&typeof value==='object'){const module=el('details');module.className='unit-editor-module';module.append(el('summary',labels[key]||key));editFields(value,module,'attributes.'+key+'.');info.append(module);}

 const kitRow=c.kits.find(k=>k.id===kit),kitDetails=el('details');kitDetails.append(el('summary','\u5957\u4ef6\u5c5e\u6027'));editFields(kitRow,kitDetails,'kit.');info.append(kitDetails);
 const list=document.getElementById('armamentList');list.replaceChildren();document.querySelector('.armament-tabs').hidden=true;
 for(const row of rows){const entry=draft.weapons[row.key],card=el('article',null,'editor-weapon-card');card.dataset.weaponKey=row.key;
 const title=el('div',null,'editor-weapon-title');if(entry.weapon.icon){const img=el('img');img.src=assetUrl(entry.weapon.icon);title.append(img);}title.append(el('strong',entry.name));card.append(title);
 const controls=el('div',null,'editor-equipment-controls');const order=el('input');order.type='number';order.min=1;order.max=99;order.value=row.order;order.dataset.field='order';order.oninput=()=>row.order=order.valueAsNumber;const label=el('label','\u88c5\u5907\u5e8f\u53f7');label.append(order);
 const role=el('select');role.dataset.field='role';for(const[k,n]of [['primary','\u4e3b\u6b66\u5668'],['secondary','\u526f\u6b66\u5668'],['action','\u884c\u52a8']])role.add(new Option(n,k));role.value=row.role;role.onchange=()=>{row.role=role.value;row.order=Math.max(0,...rows.filter(r=>r!==row&&r.role===row.role).map(r=>r.order))+1;base.customize();};
 const users=el('button','\u4f7f\u7528\u5355\u4f4d');users.onclick=()=>showUsers(row.key);const remove=el('button','\u79fb\u9664');remove.onclick=()=>{rows.splice(rows.indexOf(row),1);base.customize();};controls.append(label,role,users,remove);card.append(controls);
 const detail=el('details'),summary=el('summary','\u6b66\u5668\u5c5e\u6027');detail.append(summary);detail.className='editor-fields';entry.libraryNumber??=Object.keys(draft.weapons).indexOf(row.key)+1;
 editFields({get libraryNumber(){return entry.libraryNumber;},set libraryNumber(v){entry.libraryNumber=v;}},detail,'');
 if(!renderWeaponParameters(entry,detail))editFields(entry.weapon,detail,'weapon.',(path,value)=>{
 const w=entry.weapon,key=path.slice(7);if(key==='damagePerShot'){const total=Object.values(w.damageComponents||{}).reduce((s,v)=>s+v,0);for(const k of Object.keys(w.damageComponents||{}))w.damageComponents[k]=total?w.damageComponents[k]/total*value:0;}
 if(key.startsWith('damageComponents.'))w.damagePerShot=Object.values(w.damageComponents).reduce((s,v)=>s+v,0);
 if(key.startsWith('tuning.')||key.startsWith('heat.')||key.startsWith('projectile.')){w.editorOverrides??={};w.editorOverrides[key]=structuredClone(value);}
 const animation=entry.libraryVariant?.animation||entry.name.match(/_\[([^\]]+)\]/)?.[1];entry.name=animation?w.name.replace(/ Lv\d+$/,'')+'_['+animation+'] Lv'+w.level:w.name;title.querySelector('strong').textContent=entry.name;
 });card.append(detail);list.append(card);
 }
 const add=el('button','+');add.id='addEditorWeapon';add.title='\u6dfb\u52a0\u6b66\u5668';add.onclick=()=>addWeapon(base,rows);list.append(add);
}

export const isDeveloperBuild=()=>!!config;
