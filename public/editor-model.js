import {encyclopediaEntries} from './encyclopedia.js';

export function equipmentFor(a,id,kit){
 const c=a.units[id];if(c.kitEquipment?.[kit])return structuredClone(c.kitEquipment[kit]);
 const bindings={...c.fixedSlots,...c.handheldSlots},main=c.kitMainSlots[kit]||[0,c.kitSlots[kit]];
 const fixed=[...new Set([2,...main,...(c.kitSecondarySlots?.[kit]||[])])].filter(s=>s>0&&c.fixedSlots[s]&&a.weapons[c.fixedSlots[s]]?.mountType==='fixed');
 const rows=[];for(const slot of [...new Set([...main,...fixed])]){const key=slot===0?(c.kitMelee[kit]||bindings[slot]):bindings[slot],w=a.weapons[key]?.weapon;
 if(!w||w.disabled||w.id==='none'||w.availability?.mergedInto||/_Fake$/.test(w.id)||c.formOnlySlots?.includes(slot))continue;
 const role=fixed.includes(slot)?'secondary':'primary';rows.push({key,role,order:rows.filter(r=>r.role===role).length+1});}
 for(const key of c.actions||[])rows.push({key,role:'action',order:1});return rows;
}
export function weaponUsers(a,key){return Object.entries(a.units).filter(([id,c])=>c.kits.some(k=>equipmentFor(a,id,k.id).some(e=>e.key===key))).map(([id,c])=>({id,name:c.attributes.name}));}
export function validateEquipment(a,id,rows){
 const counts={primary:0,secondary:0,action:0},seen=new Set();
 for(const r of rows){const e=a.weapons[r.key];if(!e)throw Error('Unknown weapon: '+r.key);
 if(!(r.role in counts)||!Number.isInteger(r.order)||r.order<1||r.order>99)throw Error('Invalid equipment order');
 if(seen.has(r.role+':'+r.order))throw Error('Duplicate equipment order: '+r.order);seen.add(r.role+':'+r.order);counts[r.role]++;
 if(e.mountType==='fixed'&&!e.compatibleUnits?.includes(id))throw Error('Fixed weapon belongs to another unit: '+r.key);
 if(e.mountType==='empty'||e.weapon.disabled||e.weapon.availability?.mergedInto)throw Error('Unavailable weapon: '+r.key);
 if((e.mountType==='action')!==(r.role==='action'))throw Error('Action weapons must use the action slot');
 if(r.role==='secondary'&&!e.weapon.projectile)throw Error('This melee weapon requires a primary slot');}
 if(!counts.primary||counts.primary>5||counts.action>1)throw Error('Use 1-5 primary weapons and at most one action');
 if(new Set(rows.map(r=>r.key)).size!==rows.length)throw Error('Duplicate equipped weapon');
}
export function prepareEquipment(a){
 for(const[id,c]of Object.entries(a.units)){
 const source=c.kits.find(k=>!k.id.startsWith('__preset_'));if(!source)throw Error('Missing base configuration');
 const presets=[...(c.acquisitionPreset?[{id:'__preset_player',name:'玩家入手默认',rows:c.acquisitionPreset}]:[]),...(c.aiPresets||[]).map((p,i)=>({id:'__preset_ai_'+i,name:p.name||'AI '+(i+1),rows:p.rows}))];
 for(const preset of presets){
 validateEquipment(a,id,preset.rows);
 if(!c.kits.some(k=>k.id===preset.id))c.kits.push({...source,id:preset.id,name:preset.name});
 c.kitEquipment??={};c.kitEquipment[preset.id]=structuredClone(preset.rows);
 c.kitSlots[preset.id]=c.kitSlots[source.id];c.kitMainSlots[preset.id]=[...(c.kitMainSlots[source.id]||[0,c.kitSlots[source.id]])];
 c.kitSecondarySlots??={};c.kitSecondarySlots[preset.id]=[...(c.kitSecondarySlots[source.id]||[])];
 }
 }

 for(const[id,c]of Object.entries(a.units))for(const[kit,rows]of Object.entries(c.kitEquipment||{})){
 if(!c.kits.some(k=>k.id===kit))throw Error('Unknown kit: '+kit);validateEquipment(a,id,rows);
 const firstMelee=rows.filter(r=>r.role==='primary'&&a.weapons[r.key].weapon.type==='melee').sort((a,b)=>a.order-b.order)[0]?.key;
 for(const r of rows){const e=a.weapons[r.key];if(r.role==='action')continue;
 if(e.mountType==='handheld'){if(!c.allowedWeapons.includes(r.key))c.allowedWeapons.push(r.key);if(r.key===firstMelee){c.kitMelee[kit]=r.key;continue;}}
 const bindings={...c.fixedSlots,...c.handheldSlots};if(Object.entries(bindings).some(([slot,key])=>Number(slot)>0&&key===r.key))continue;
 const slot=Math.max(2,...Object.keys(bindings).map(Number))+1;(e.mountType==='handheld'?c.handheldSlots:c.fixedSlots)[slot]=r.key;
 }}return a;
}
export function applyEquipment(output,a){
 for(const m of [output,...Object.values(output.roster||{})]){const c=a.units[m.unit.id],bindings={...c.fixedSlots,...c.handheldSlots};m.kitActions={};
 for(const[kit,rows]of Object.entries(c.kitEquipment||{})){const ordered=role=>rows.filter(r=>r.role===role).sort((a,b)=>a.order-b.order);
 const slot=r=>r.key===c.kitMelee[kit]&&r.role==='primary'?0:Number(Object.entries(bindings).find(([s,k])=>Number(s)>0&&k===r.key)?.[0]);
 m.kitMainSlots[kit]=ordered('primary').map(slot);m.kitSecondarySlots[kit]=ordered('secondary').map(slot);m.kitSlots[kit]=m.kitMainSlots[kit].find(s=>s>0)??0;
 m.kitActions[kit]=ordered('action').map(r=>structuredClone(a.weapons[r.key].weapon));m.unit.weaponKits.find(k=>k.id===kit).weapons=rows.map(r=>a.weapons[r.key].weapon.id);
 }}
}
export function releaseCatalog(source){const all=[source,...Object.values(source.roster||{})],available=all.filter(m=>!m.unit.wip);if(!available.length)throw Error('Cannot package: all units are WIP');
 const root=structuredClone({...source,...available[0]});root.roster={};for(const m of available.slice(1)){const copy=structuredClone(m);delete copy.roster;root.roster[m.unit.id]=copy;}root.encyclopedia=encyclopediaEntries(source);delete root.unit.wip;for(const m of Object.values(root.roster))delete m.unit.wip;return root;
}
