import {openWeaponPicker} from './editor-weapon-picker.js';
import {openPresetEditor} from './preset-editor.js';
import {loadoutSpec} from './weapon-loadout.js';
import {unitData} from './catalog.js';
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
let saved=config?structuredClone(config.armory):null,draft,editing=false;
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
async function save(base,button){
 try{
  for(const input of document.querySelectorAll('#hangarContent input,#hangarContent textarea'))if(!input.checkValidity()){input.reportValidity();return;}
  checkValues(draft);for(const c of Object.values(draft.units))for(const key of ['hp','en','cost'])if(c.attributes.stats[key]<0)throw Error('Invalid '+key);
  for(const c of Object.values(draft.units)){if(c.kitEquipment?.__preset_player)c.acquisitionPreset=structuredClone(c.kitEquipment.__preset_player);for(let i=0;i<(c.aiPresets?.length||0);i++)if(c.kitEquipment?.['__preset_ai_'+i])c.aiPresets[i].rows=structuredClone(c.kitEquipment['__preset_ai_'+i]);}
  const compiled=compileArmaments(base.data,draft);
  base.editorSaving=true;
  button.disabled=true;
  // Source writes go through the local developer service, never a file picker.
  if(!config.saveEndpoint)throw Error('请先打开项目目录的 ProjectWar-Developer.exe，再编辑并保存。开发版启动后直接覆盖项目配置，无需选择文件夹。');
  const newImages=await loadImages(compiled);
  if(config.saveEndpoint){
   const patch={};for(const section of ['units','weapons'])patch[section]=Object.fromEntries(Object.entries(draft[section]).filter(([id,value])=>changed(value,saved[section][id])));
   const response=await fetch(config.saveEndpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:config.saveToken,revision:config.revision,patch})});const result=await response.json();if(!response.ok)throw Error(result.error||'Save failed');
   config.revision=result.revision;config.armory=structuredClone(draft);
  }
  const patch={revision:config.revision};for(const s of ['units','weapons'])patch[s]=Object.fromEntries(Object.entries(draft[s]).filter(([id,v])=>changed(v,config.armory[s][id])));
  try{localStorage.setItem(storage,JSON.stringify(patch));}catch{}
  const activeSpec=loadoutSpec(unitData(base.data,base.profile.unit),base.profile.kit);
  const editedRows=activeSpec?draft.units[base.profile.unit].kitEquipment?.[activeSpec.legacy]:null;
  saved=structuredClone(draft);editing=false;Object.assign(base.data,compiled);clearUnitCache(base.data);
  if(editedRows){const token='slots:'+JSON.stringify([activeSpec.legacy,editedRows.filter(r=>r.role==='primary').sort((a,b)=>a.order-b.order).map(r=>r.key)]);if(loadoutSpec(unitData(base.data,base.profile.unit),token))base.setUnitKit(base.profile.unit,token,base.customizeSlot);}
Object.assign(base.images,newImages);await base.actions.editorRefresh?.();base.render();status('\u5df2\u4fdd\u5b58\u5230\u9879\u76ee');
 }catch(e){status(e.name==='AbortError'?'\u5df2\u53d6\u6d88\u4fdd\u5b58':e.message);}finally{base.editorSaving=false;button.disabled=false;}
}
function showUsers(key){const d=el('dialog',null,'editor-dialog');d.append(el('h2','\u4f7f\u7528\u6b64\u6b66\u5668\u7684\u5355\u4f4d'));for(const u of weaponUsers(draft,key))d.append(el('p',u.name+' / '+u.id));const close=el('button','\u5173\u95ed');close.onclick=()=>d.close();d.append(close);d.onclose=()=>d.remove();document.body.append(d);d.showModal();}
function addWeapon(base,rows,targetRole=null,targetOrder=null){
 const entries=Object.entries(draft.weapons).filter(([key,e])=>e.mountType!=='empty'&&(e.weapon.placeholder?e.reservedRole===(targetRole||'primary')&&e.reservedOrder===(targetOrder||Array.from({length:5},(_,i)=>i+1).find(i=>!rows.some(r=>r.role==='primary'&&r.order===i))):true)&&(e.weapon.placeholder||!targetRole|| (targetRole==='primary'?!/^Common_Push/.test(e.weapon.id):!!e.weapon.projectile||/^Common_Push/.test(e.weapon.id)))&&(!e.weapon.disabled||e.weapon.placeholder)&&!e.weapon.availability?.mergedInto&&!/_Fake$/.test(e.weapon.id)&&(e.mountType!=='fixed'||e.compatibleUnits?.includes(base.profile.unit))&&!rows.some(r=>r.key===key));
 openWeaponPicker(entries,(key,e)=>{const role=targetRole||(e.mountType==='fixed'||/^Common_Push/.test(e.weapon.id)?'secondary':'primary'),limit=role==='primary'?5:3,order=targetOrder||Array.from({length:limit},(_,i)=>i+1).find(i=>!rows.some(r=>r.role===role&&r.order===i));if(!order)return;rows.push({key,role,order});base.customize();});
}
function chooseWeaponIcon(entry,onchange){
 const dialog=el('dialog',null,'editor-dialog weapon-icon-picker'),search=el('input'),list=el('div',null,'weapon-icon-options');
 search.placeholder='搜索武器名称 / 图标路径';
 const labels={BeamRifle_1:'光束步枪',BeamGun_1:'光束枪／光束喷枪',ArmGun_1:'腕部实弹武器',ArmGun_2:'腕部光束武器'};
 const render=()=>{list.replaceChildren();const seen=new Set();for(const source of Object.values(draft.weapons)){const icon=source.weapon.icon,label=labels[icon?.split('/').at(-1)?.replace('.png','')]||source.name;if(!icon||seen.has(icon)||!(label+' '+icon).toLowerCase().includes(search.value.toLowerCase()))continue;seen.add(icon);
 const button=el('button'),img=el('img');img.src=assetUrl(icon);img.alt=source.name;button.title=source.name+' / '+icon;button.dataset.icon=icon;button.setAttribute('aria-pressed',String(icon===entry.weapon.icon));button.append(img,el('span',label));
 button.onclick=()=>{entry.weapon.icon=icon;onchange();dialog.close();};list.append(button);}};
 const close=el('button','取消');close.onclick=()=>dialog.close();dialog.append(el('h3','更换武器图标'),el('p','同一武器库条目的所有使用单位共享此图标。'),search,list,close);search.oninput=render;dialog.onclose=()=>dialog.remove();document.body.append(dialog);render();dialog.showModal();
}
export function mountUnitEditor(base){
 if(!config)return;
 const banner=document.querySelector('.custom-banner'),button=el('button',editing?'\u4fdd\u5b58':'\u7f16\u8f91');button.id='unitEditorToggle';button.type='button';banner.append(button);button.onclick=()=>{if(editing)save(base,button);else{draft=structuredClone(saved);const spec=loadoutSpec(unitData(base.data,base.profile.unit),base.profile.kit);if(spec){const unit=draft.units[base.profile.unit];unit.kitEquipment??={};unit.kitEquipment[spec.legacy]=[...spec.keys.map((key,i)=>({key,role:'primary',order:spec.defaults.mainOrders?.[i]??i+1})),...spec.defaults.secondary.map((key,i)=>({key,role:'secondary',order:spec.defaults.secondaryOrders?.[i]??i+1})),...spec.defaults.actions.map((key,i)=>({key,role:'action',order:i+1}))];}editing=true;base.customize();}};
 const message=el('span',null,'unit-editor-status');message.id='unitEditorStatus';banner.append(message);
 const native=el('button','\u539f MOD \u6b66\u5668\u914d\u7f6e');native.id='nativeWeaponConfigurations';native.onclick=()=>{
  const d=el('dialog',null,'editor-dialog'),search=el('input'),list=el('div');search.placeholder='\u641c\u7d22\u6b66\u5668 / \u89e3\u9501\u6761\u4ef6';
  const render=()=>{list.replaceChildren();for(const[id,row]of Object.entries(config.nativeConfigurations?.[base.profile.unit]||{})){if(!JSON.stringify(row).toLowerCase().includes(search.value.toLowerCase())&&!id.toLowerCase().includes(search.value.toLowerCase()))continue;const detail=el('details');detail.append(el('summary',(row.configuration.name||row.configuration.sourceName||id)+' / '+id));const pre=el('pre',JSON.stringify(row,null,2));pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';detail.append(pre);list.append(detail);}};
  search.oninput=render;render();const close=el('button','\u5173\u95ed');close.onclick=()=>d.close();d.append(search,list,close);d.onclose=()=>d.remove();document.body.append(d);d.showModal();
 };banner.append(native);
 const defaults=el('button','默认配置 / AI');defaults.id='viewDefaultEquipment';defaults.onclick=()=>{
 if(!editing){button.click();document.getElementById('viewDefaultEquipment').click();return;}
 openPresetEditor(base,draft,()=>{base.customize();status('默认配置已应用到草稿，点击保存写入项目');});
 };banner.append(defaults);
 if(!editing)return;
 const cancel=el('button','\u53d6\u6d88');cancel.id='unitEditorCancel';cancel.onclick=()=>{editing=false;draft=null;base.customize();};banner.append(cancel);
 const c=draft.units[base.profile.unit],kit=loadoutSpec(unitData(base.data,base.profile.unit),base.profile.kit)?.legacy||c.kits[0].id;c.kitEquipment??={};c.kitEquipment[kit]??=equipmentFor(draft,base.profile.unit,kit);const rows=c.kitEquipment[kit];
 const info=document.querySelector('.unit-info-body');info.replaceChildren();info.classList.add('editor-fields');document.querySelector('.unit-info-tabs').hidden=true;
 const flag=el('label','WIP'),check=el('input');check.id='unitWip';check.type='checkbox';check.checked=!!c.wip;check.onchange=()=>c.wip=check.checked;flag.append(check);info.append(flag);
 const labels={stats:'\u57fa\u7840\u6570\u636e',attackBonuses:'\u4f24\u5bb3\u52a0\u6210',defenses:'\u6297\u6027',shield:'\u76fe\u724c'};
 const general=el('details');general.append(el('summary','\u5355\u4f4d\u6807\u8bc6\u4e0e\u63a8\u8fdb'));const basics={};
 for(const key of Object.keys(c.attributes))if(c.attributes[key]===null||typeof c.attributes[key]!=='object')Object.defineProperty(basics,key,{enumerable:true,get:()=>c.attributes[key],set:v=>c.attributes[key]=v});
 editFields(basics,general,'attributes.');info.append(general);
 for(const[key,value]of Object.entries(c.attributes))if(value&&typeof value==='object'){const module=el('details');module.className='unit-editor-module';module.append(el('summary',labels[key]||key));editFields(value,module,'attributes.'+key+'.');info.append(module);}

 const list=document.getElementById('armamentList');list.replaceChildren();document.querySelectorAll('[data-armament]').forEach(b=>{b.disabled=b.dataset.armament!=='weapons';b.setAttribute('aria-pressed',String(!b.disabled));b.onclick=null;});
 const host=document.getElementById('weaponDetailsBody');host.replaceChildren();host.classList.add('equipment-editing');
 const selectedEditorWeapon=base.editorWeaponKey;
 const activate=(card,panel)=>{base.editorWeaponKey=card.dataset.weaponKey;for(const child of host.children)child.hidden=child!==panel;for(const child of list.children)child.classList.toggle('selected',child===card);};

 for(const position of [...Array.from({length:5},(_,i)=>({role:'primary',order:i+1})),...Array.from({length:3},(_,i)=>({role:'secondary',order:i+1}))]){const row=rows.find(r=>r.role===position.role&&r.order===position.order);
 if(!row){const empty=el('button',(position.role==='primary'?'主武器 ':'副武器 ')+position.order+' · 未配置 +','armament-card empty-editor-slot');empty.dataset.slotRole=position.role;empty.dataset.slotOrder=position.order;empty.onclick=()=>addWeapon(base,rows,position.role,position.order);list.append(empty);continue;}
 const entry=draft.weapons[row.key],card=el('article',null,'armament-card editor-weapon-card');card.dataset.weaponKey=row.key;
 const panel=el('div',null,'editor-detail-panels'),effect=el('section',null,'weapon-effect-panel'),replacements=el('section',null,'weapon-replacement-panel');
 panel.append(effect,replacements);panel.hidden=true;host.append(panel);
 replacements.append(el('h3','可替换武器'));const replacementList=el('div',null,'weapon-replacement-list');replacements.append(replacementList);

 const title=el('h3',entry.weapon.name),badge=el('b',row.role==='primary'?String(row.order):row.role==='secondary'?'Q':'E','armament-slot');
 if(entry.weapon.icon){const img=el('img',null,'armament-icon');img.src=assetUrl(entry.weapon.icon);card.append(img);}
 const brief=el('p', '伤害 '+(entry.weapon.damagePerShot||0)+' · DP '+(entry.weapon.nativePayload?.DpDamage||0)+' · COST +'+(entry.weapon.costIncrement||0));
 card.append(title,brief,badge);
 const art=el('div',null,'weapon-detail-art');if(entry.weapon.icon){const img=el('img');img.src=assetUrl(entry.weapon.icon);art.append(img);}effect.append(art,el('h3',entry.weapon.name));
 art.classList.add('editable-weapon-icon');art.title='点击更换武器图标';art.tabIndex=0;art.setAttribute('role','button');art.setAttribute('aria-label','更换武器图标');
 const changeIcon=()=>chooseWeaponIcon(entry,()=>{base.editorWeaponKey=row.key;base.customize();});
 art.onclick=changeIcon;art.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();changeIcon();}};
 const smallIcon=card.querySelector('.armament-icon');if(smallIcon){smallIcon.title='更换武器图标';smallIcon.onclick=e=>{e.stopPropagation();changeIcon();};}


 const controls=el('div',null,'editor-equipment-controls');const order=el('input');order.type='number';order.min=1;order.max=row.role==='primary'?5:3;order.value=row.order;order.dataset.field='order';order.oninput=()=>row.order=order.valueAsNumber;const label=el('label','\u88c5\u5907\u5e8f\u53f7');label.append(order);
 const role=el('select');role.dataset.field='role';for(const[k,n]of [['primary','\u4e3b\u6b66\u5668'],['secondary','\u526f\u6b66\u5668']])role.add(new Option(n,k));role.value=row.role;role.onchange=()=>{row.role=role.value;row.order=Math.max(0,...rows.filter(r=>r!==row&&r.role===row.role).map(r=>r.order))+1;base.customize();};
 const users=el('button','\u4f7f\u7528\u5355\u4f4d');users.onclick=()=>showUsers(row.key);const remove=el('button','\u79fb\u9664');remove.onclick=()=>{rows.splice(rows.indexOf(row),1);base.customize();};controls.append(label,role,users,remove);effect.append(controls);
 if(row.role==='primary'&&entry.mountType==='handheld'){
 const index=rows.filter(r=>r.role==='primary').sort((a,b)=>a.order-b.order).indexOf(row),model=unitData(base.data,base.profile.unit);
 const candidates=Object.entries(draft.weapons).filter(([key,e])=>e.mountType==='handheld'&&e.weapon.tuning&&(!e.weapon.disabled||e.weapon.placeholder)&&!e.weapon.availability?.mergedInto&&!/_Fake$/.test(e.weapon.id)&&(e.weapon.placeholder?e.reservedRole===row.role&&e.reservedOrder===row.order:entry.weapon.placeholder||(e.weapon.type==='melee')===(entry.weapon.type==='melee')));
 let allowed=[...new Set([row.key,...(c.mainWeaponSlots?.[index]??candidates.filter(([key])=>model.loadoutLibrary?.[key]).map(([key])=>key))])];
 const persist=()=>{c.mainWeaponSlots??={};c.mainWeaponSlots[index]=[...allowed];for(const key of allowed){if(!c.allowedWeapons.includes(key))c.allowedWeapons.push(key);if(!Object.values(c.handheldSlots).includes(key)&&!Object.values(c.kitMelee).includes(key)){const slot=Math.max(2,...Object.keys({...c.handheldSlots,...c.fixedSlots}).map(Number))+1;c.handheldSlots[slot]=key;}}};
 const renderAllowed=()=>{
 replacementList.replaceChildren();
 for(const key of allowed){const weapon=draft.weapons[key]?.weapon||model.loadoutLibrary[key]?.weapon;if(!weapon)continue;
 const tile=el('div',null,'replacement-weapon');tile.dataset.weaponKey=key;
 const img=el('img');if(weapon.icon)img.src=assetUrl(weapon.icon);
 const body=el('span');body.append(el('strong',weapon.name),el('small','COST +'+(weapon.costIncrement||0)));
 const remove=el('button',key===row.key?'装备中':'移除');remove.className='remove-replacement';remove.disabled=key===row.key;
 remove.onclick=e=>{e.stopPropagation();allowed=allowed.filter(k=>k!==key);persist();renderAllowed();};
 const duplicate=rows.some(r=>r!==row&&r.role==='primary'&&r.key===key);
 tile.setAttribute('role','button');tile.tabIndex=0;tile.setAttribute('aria-pressed',String(key===row.key));tile.setAttribute('aria-disabled',String(duplicate));
 const equip=()=>{if(key===row.key||duplicate)return;persist();row.key=key;base.editorWeaponKey=key;base.customize();};
 tile.onclick=e=>{if(!e.target.closest('button'))equip();};
 tile.onkeydown=e=>{if(e.target===tile&&(e.key==='Enter'||e.key===' ')){e.preventDefault();equip();}};

 tile.append(img,body,remove);replacementList.append(tile);
 }
 const add=el('button','+ 添加可替换武器','add-replacement');add.onclick=()=>{
 openWeaponPicker(candidates.filter(([key])=>!allowed.includes(key)),key=>{allowed.push(key);persist();renderAllowed();},'添加可替换武器');
 };replacementList.append(add);
 };renderAllowed();
 }

 const detail=el('details'),summary=el('summary','\u6b66\u5668\u5c5e\u6027');detail.append(summary);detail.className='editor-fields';entry.libraryNumber??=Object.keys(draft.weapons).indexOf(row.key)+1;
 editFields({get libraryNumber(){return entry.libraryNumber;},set libraryNumber(v){entry.libraryNumber=v;}},detail,'');
 if(entry.weapon.placeholder)detail.append(el('p','预留空武器：不攻击、不增加 COST。可在下方配置以后允许替换的武器；解锁条件尚未启用。'));else if(!renderWeaponParameters(entry,detail))editFields(entry.weapon,detail,'weapon.',(path,value)=>{
 const w=entry.weapon,key=path.slice(7);if(key==='damagePerShot'){const total=Object.values(w.damageComponents||{}).reduce((s,v)=>s+v,0);for(const k of Object.keys(w.damageComponents||{}))w.damageComponents[k]=total?w.damageComponents[k]/total*value:0;}
 if(key.startsWith('damageComponents.'))w.damagePerShot=Object.values(w.damageComponents).reduce((s,v)=>s+v,0);
 if(key.startsWith('tuning.')||key.startsWith('heat.')||key.startsWith('projectile.')){w.editorOverrides??={};w.editorOverrides[key]=structuredClone(value);}
 const animation=entry.libraryVariant?.animation||entry.name.match(/_\[([^\]]+)\]/)?.[1];entry.name=animation?w.name.replace(/ Lv\d+$/,'')+'_['+animation+'] Lv'+w.level:w.name;title.textContent=entry.name;
 });detail.open=true;effect.append(detail);list.append(card);
 if(!replacementList.children.length)replacementList.append(el('p','此武装没有可编辑的替换范围'));
 card.classList.add('edit-weapon-parameters');card.tabIndex=0;card.setAttribute('role','button');card.onclick=()=>activate(card,panel);card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate(card,panel);}};
 title.onclick=()=>activate(card,panel);
 if(selectedEditorWeapon===row.key||host.children.length===1)activate(card,panel);

 }

}

export const isDeveloperBuild=()=>!!config;
