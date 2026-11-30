import fs from 'node:fs';import path from 'node:path';import {readArmory} from './build-armaments.mjs';
const a=readArmory(),root=path.resolve('data/armaments'),counterEntries=Object.values(a.weapons).filter(e=>e.weapon.counter?.active),aliases={...a.aliases};
const definitions=[['single','单手','EF_BeamSaber_A',[1,2]],['dual','双持','EF_BeamSaber_Double_DBDF',[1,2]],['unarmedTackle','徒手（冲撞）','CloseCombat_A',[1]]];
const canonical=(branch,level)=>`MeleeCounter_${branch}_Lv${level}`;
const replacements={};
for(const e of counterEntries){const b=e.weapon.counter.branch,branch=['unarmed','unarmedTackle'].includes(b)?'unarmedTackle':b==='dual'?'dual':'single';replacements[e.id]=canonical(branch,branch==='unarmedTackle'?1:e.weapon.level||1);}
for(const [branch,label,base,levels]of definitions)for(const level of levels){
 const id=canonical(branch,level),source=base+(level>1?'_Lv'+level:''),old=source+(branch==='unarmedTackle'?'_CounterTackle':'_Counter');
 const entry=structuredClone(a.weapons[id]||a.weapons[old]);if(!entry)throw Error('Missing counter source '+old);
 const previous=entry.id;entry.id=entry.weapon.id=id;entry.name=entry.weapon.name=`格斗反击 · ${label} Lv${level}`;entry.weapon.localization={zh:{name:entry.name}};entry.weapon.counter.branch=branch;entry.counterSource=source;
 for(const layer of entry.presentation.layers||[])if(layer.visibleWhen?.heldWeapon===previous)layer.visibleWhen.heldWeapon=id;
 fs.writeFileSync(path.join(root,'weapons',id+'.json'),JSON.stringify(entry,null,2)+'\n');
}
function migrate(value){if(typeof value==='string')return replacements[value]||value;if(Array.isArray(value)){const mapped=value.map(migrate);return mapped.every(x=>typeof x==='string')?[...new Set(mapped)]:mapped;}if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[replacements[k]||k,migrate(v)]));return value;}
for(const section of ['units','profiles','roster'])for(const file of fs.readdirSync(path.join(root,section))){if(!file.endsWith('.json'))continue;const target=path.join(root,section,file),text=fs.readFileSync(target,'utf8'),value=JSON.parse(text),next=migrate(value);if(JSON.stringify(next)!==JSON.stringify(value))fs.writeFileSync(target,JSON.stringify(next,null,2)+'\n');}
for(const [old,next]of Object.entries(replacements))if(old!==next){aliases[old]=next;const target=path.resolve(root,'weapons',old+'.json');if(path.dirname(target)!==path.join(root,'weapons'))throw Error('Invalid cleanup path');fs.unlinkSync(target);}
for(const [old,next]of Object.entries(aliases))aliases[old]=replacements[next]||next;
fs.writeFileSync(path.join(root,'aliases.json'),JSON.stringify(aliases,null,2)+'\n');
for(const branch of ['unarmed','twoHanded','thrust']){delete a.templates.meleeCounters[branch];delete a.templates['counter_'+branch];}
fs.writeFileSync(path.join(root,'templates.json'),JSON.stringify(a.templates,null,2)+'\n');
console.log('Counter library: single Lv1/Lv2, dual Lv1/Lv2, unarmed tackle Lv1; legacy references migrated.');
