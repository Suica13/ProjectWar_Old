import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
const root=path.resolve(import.meta.dirname,'..');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const clone=value=>structuredClone(value);
const unsupportedStats=new Set(['accuracy','actionPoints','actionCost','hit','hitMultiplier','hitBonus','sourceHit','WeaponAccuracy','AntiSizeSmallAccuracy','AntiSizeLargeAccuracy']);
export function stripTurnBasedStats(value){if(Array.isArray(value)){for(const x of value)stripTurnBasedStats(x);}else if(value&&typeof value==='object'){for(const key of Object.keys(value)){if(unsupportedStats.has(key))delete value[key];else stripTurnBasedStats(value[key]);}}return value;}
const pick=(value,keys)=>Object.fromEntries(keys.filter(k=>value?.[k]!==undefined).map(k=>[k,clone(value[k])]));
export function projectWarAttributes(a){
 const out=pick(a,['name','stats','attackBonuses','defenses','shield','boostCapacity','combatRole']);
 if(out.stats){out.stats=pick(out.stats,['hp','en','cost','adaptability']);if(out.stats.adaptability)out.stats.adaptability=pick(out.stats.adaptability,['ground','space','water','air','atmosphere']);}
 if(out.attackBonuses)out.attackBonuses=pick(out.attackBonuses,['shooting','melee','shell','beam']);
 if(out.defenses)out.defenses=pick(out.defenses,['shell','beam','melee','dp']);
 if(out.shield){out.shield=pick(out.shield,['hp','defenses']);if(out.shield.defenses)out.shield.defenses=pick(out.shield.defenses,['shell','beam','melee','dp']);}
 return out;
}
function rewrite(value,names){
 if(typeof value==='string')return names[value]??value;
 if(Array.isArray(value))return value.map(v=>rewrite(v,names));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,rewrite(v,names)]));
 return value;
}
export function readArmory(directory=path.join(root,'data/armaments')){
 const files=sub=>Object.fromEntries(fs.readdirSync(path.join(directory,sub)).filter(f=>f.endsWith('.json')).map(f=>[f.slice(0,-5),read(path.join(directory,sub,f))]));
 return {weapons:stripTurnBasedStats(files('weapons')),units:Object.fromEntries(Object.entries(stripTurnBasedStats(files('units'))).map(([id,c])=>[id,{...c,attributes:projectWarAttributes(c.attributes)}])),profiles:files('profiles'),roster:fs.existsSync(path.join(directory,'roster'))?files('roster'):{},music:fs.existsSync(path.join(directory,'music.json'))?read(path.join(directory,'music.json')):null};
}
export function compileArmaments(source,armory){
 const output=clone(source);output.roster={...clone(armory.roster||{}),...output.roster};if(armory.music){output.music=clone(armory.music.battle);output.menuMusic=clone(armory.music.menu);}const models=[output,...Object.values(output.roster||{})];
 for(const model of models){
  const id=model.unit.id,c=armory.units[id],profile=armory.profiles[id];
  if(!c||!profile)throw Error(`Missing unit armament configuration: ${id}`);
  model.unit.layers=clone(profile.layers);model.unit.materials.textures=clone(profile.materials);model.animations=clone(profile.animations);
  if(c.attributes)Object.assign(model.unit,projectWarAttributes(c.attributes),{id});
  stripTurnBasedStats(model.unit.stats);
  const fixedWeapon=key=>{
   const e=armory.weapons[key];
   if(!e||e.mountType==='handheld'||!e.compatibleUnits?.includes(id))throw Error(`${id}: invalid fixed weapon binding ${key}`);
   return clone(e.weapon);
  };
  if(c.actions)model.skills=c.actions.map(fixedWeapon);
  const allowed=new Set(c.allowedWeapons);
  for(const key of allowed)if(!armory.weapons[key]||armory.weapons[key].mountType!=='handheld')throw Error(`${id}: unknown handheld weapon ${key} (fixed weapons cannot be shared)`);
  const slots=new Map([...Object.entries(c.fixedSlots).map(([slot,w])=>[Number(slot),fixedWeapon(w)])]);
  const keys=new Map(),used=new Set();
  for(const [slot,key] of Object.entries(c.handheldSlots)){
   if(slots.has(Number(slot))&&!(Number(slot)===0&&slots.get(0).id.startsWith('Common_Cqb')))throw Error(`${id}: slot ${slot} is occupied by a fixed weapon`);
   if(!allowed.has(key)||!armory.weapons[key])throw Error(`${id}: weapon not allowed: ${key}`);
   if((Number(slot)===0)!==(armory.weapons[key].weapon.type==='melee'))throw Error(`${id}: slot 0 is melee; other slots are ranged`);
   slots.set(Number(slot),clone(armory.weapons[key].weapon));keys.set(Number(slot),key);used.add(key);
  }
  for(const key of Object.values(c.kitMelee)){
   if(!allowed.has(key)||armory.weapons[key]?.weapon.type!=='melee')throw Error(`${id}: invalid kit melee ${key}`);
   used.add(key);
  }
  const kitIds=new Set();for(const kit of c.kits){if(kitIds.has(kit.id))throw Error(`${id}: duplicate kit ${kit.id}`);kitIds.add(kit.id);}
  for(const key of Object.keys(c.kitMelee))if(!kitIds.has(key))throw Error(`${id}: unknown melee kit ${key}`);
  const nativeKeys=new Set([...Object.values(profile.originalSlots),...Object.values(profile.originalKitMelee)]);
  // Remove portable native attachments only when their weapon is no longer equipped.
  const removed=new Set();for(const key of nativeKeys)if(!used.has(key))for(const l of armory.weapons[key].presentation.layers)removed.add(l.name);
  model.unit.layers=model.unit.layers.filter(l=>!removed.has(l.name));
  const customized=JSON.stringify(c.handheldSlots)!==JSON.stringify(profile.originalSlots)||JSON.stringify(c.kitMelee)!==JSON.stringify(profile.originalKitMelee)||JSON.stringify(c.kitSlots)!==JSON.stringify(profile.originalKitSlots)||JSON.stringify(c.kits)!==JSON.stringify(profile.originalKits)||JSON.stringify(c.kitMainSlots)!==JSON.stringify(profile.originalKitMainSlots);
  const prepared=new Map();
  for(const key of used){
   const entry=armory.weapons[key];let weapon=clone(entry.weapon);
   const native=nativeKeys.has(key);
   const weaponSlots=[...keys].filter(([,v])=>v===key).map(([slot])=>slot);
   const kits=c.kits.filter(k=>c.kitMelee[k.id]===key||(!c.kitMelee[k.id]&&keys.get(0)===key)||(c.kitMainSlots[k.id]||[0,c.kitSlots[k.id]]).some(slot=>slot!==0&&weaponSlots.includes(slot))).map(k=>k.id);
   if(native){
    Object.assign(model.animations,clone(entry.presentation.animations));
    for(const layer of entry.presentation.layers){
     const index=model.unit.layers.findIndex(l=>l.name===layer.name);
     if(index>=0)model.unit.layers[index]=clone(layer);else model.unit.layers.push(clone(layer));
     model.unit.materials.textures[layer.texture]='@/'+entry.presentation.textures[layer.texture];
    }
   }
   if(native&&customized){
    const names=new Set(entry.presentation.layers.map(l=>l.name));
    for(const layer of model.unit.layers)if(names.has(layer.name))layer.visibleWhen={...layer.visibleWhen,kit:kits};
   }
   if(!native){
    const names={},prefix=`Armory_${key.replace(/[^a-zA-Z0-9_]/g,'_')}`;
    for(const name of Object.keys(entry.presentation.animations))names[name]=`${name}__${prefix}`;
    for(const l of entry.presentation.layers)names[l.name]=`${prefix}_${l.name}`;
    weapon=rewrite(weapon,names);weapon.id=entry.weapon.id;
    for(const [name,clip] of Object.entries(entry.presentation.animations))model.animations[names[name]]=clone(clip);
    for(const original of entry.presentation.layers){
     const layer=clone(original);layer.name=names[layer.name];layer.texture=`${prefix}_${layer.texture}`;
     layer.visibleWhen={...layer.visibleWhen,kit:kits};
     if(original.visibleWhen?.heldWeapon)layer.visibleWhen.heldWeapon=weapon.id;
     model.unit.materials.textures[layer.texture]='@/'+entry.presentation.textures[original.texture];
     if(!model.unit.skeleton[layer.bone])throw Error(`${id}/${key}: missing attachment bone ${layer.bone}`);
     model.unit.layers.push(layer);
    }
   }
   prepared.set(key,weapon);
  }
  for(const [slot,key] of keys)slots.set(slot,clone(prepared.get(key)));
  const max=Math.max(...slots.keys());model.weapons=[];
  for(let slot=0;slot<=max;slot++){if(!slots.has(slot))throw Error(`${id}: missing runtime slot ${slot}`);model.weapons.push(slots.get(slot));}
  model.kitSlots=clone(c.kitSlots);if(Object.keys(c.kitMainSlots).length)model.kitMainSlots=clone(c.kitMainSlots);else delete model.kitMainSlots;
  if(Object.keys(c.kitMelee).length)model.kitMelee=Object.fromEntries(Object.entries(c.kitMelee).map(([kit,key])=>[kit,clone(prepared.get(key))]));else if('kitMelee' in model)model.kitMelee={};
  model.unit.weaponKits=c.kits.map(kit=>{
   const primary=c.kitSlots[kit.id],main=c.kitMainSlots[kit.id]||[0,primary];
   if(!Number.isInteger(primary)||primary<1||primary===2||!slots.has(primary)||!main.includes(primary))throw Error(`${id}: invalid primary slot for ${kit.id}`);
   if(main.some(slot=>!slots.has(slot)||slot===2)||new Set(main).size!==main.length||main.length>5)throw Error(`${id}: invalid main slots for ${kit.id}`);
   const melee=model.kitMelee?.[kit.id]||model.weapons[0];
   const ids=main.filter(slot=>slot!==0).map(slot=>model.weapons[slot].id);
   ids.push(melee.id);if(!model.weapons[2].disabled)ids.push(model.weapons[2].id);
   ids.push(...model.skills.map(w=>w.id));
   return {...clone(kit),weapons:[...new Set(ids)]};
  });
 }
 return output;
}
export function buildArmaments(){
 const target=path.join(root,'public/assets/rgm79.json'),output=compileArmaments(read(target),readArmory());
 const visuals=path.join(root,'data/visual-effects.json');if(fs.existsSync(visuals)){const custom=read(visuals);Object.assign(output.effects,custom.effects);output.presentation.deathTransition=custom.deathTransition;}
 delete output.effects.Ground_Spark_Start;delete output.effects.Ground_Spark_End;
 fs.writeFileSync(target,JSON.stringify(output,null,2)+'\n');
 const catalog=path.join(root,'public/catalog.js');fs.writeFileSync(catalog,fs.readFileSync(catalog,'utf8').replace(/export const UNIT_IDS = \[[\s\S]*?\];/, 'export const UNIT_IDS = '+JSON.stringify([output.unit.id,...Object.keys(output.roster)],null,2)+';'));return output;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){buildArmaments();console.log('Armament definitions validated and runtime catalog generated');}
