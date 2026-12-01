import {validateBindings} from './equipment-bindings.js';
import {normalizeEquipmentPenalties} from './equipment-penalties.js';
import {prepareShields} from './shield-equipment.js';
import {unitWeaponEntry} from './weapon-adapters.js';
import {resolveWeaponTemplates} from './weapon-templates.js';
import {prepareEquipment,applyEquipment} from './editor-model.js';
const clone=value=>structuredClone(value);
const unsupportedStats=new Set(['accuracy','actionPoints','actionCost','hit','hitMultiplier','hitBonus','sourceHit','WeaponAccuracy','AntiSizeSmallAccuracy','AntiSizeLargeAccuracy']);
export function stripTurnBasedStats(value){if(Array.isArray(value)){for(const x of value)stripTurnBasedStats(x);}else if(value&&typeof value==='object'){for(const key of Object.keys(value)){if(unsupportedStats.has(key))delete value[key];else stripTurnBasedStats(value[key]);}}return value;}
const pick=(value,keys)=>Object.fromEntries(keys.filter(k=>value?.[k]!==undefined).map(k=>[k,clone(value[k])]));
export function projectWarAttributes(a){
 const out=pick(a,['name','stats','attackBonuses','defenses','shield','boostCapacity','combatRole','resistanceImportVersion','durabilityImportVersion','energyImportVersion','animationOverrides','abilities']);
 if(out.stats){out.stats=pick(out.stats,['hp','en','cost','adaptability']);if(out.stats.adaptability)out.stats.adaptability=pick(out.stats.adaptability,['ground','space','water','air','atmosphere']);}
 if(out.stats?.adaptability?.water===50)out.stats.adaptability.water=75;
 if(a.duel)out.duel=pick(a.duel,['dpMax','boostFuelUsePerSecond','boostRecoverSpeed','boostOverHeatRecoverSpeed']);
 if(out.attackBonuses)out.attackBonuses=pick(out.attackBonuses,['shooting','melee','shell','beam']);
 if(out.defenses)out.defenses=pick(out.defenses,['shell','beam','melee','dp','sp']);
 if(out.shield){out.shield=pick(out.shield,['hp','defenses']);if(out.shield.defenses)out.shield.defenses=pick(out.shield.defenses,['shell','beam','melee','dp','sp']);}
 // Unversioned imports use native defenses; normalize once, preserving later editor values.
 if(out.resistanceImportVersion!==1){
  for(const defenses of [out.defenses,out.shield?.defenses])for(const kind of ['shell','beam','melee','dp'])for(const field of ['percent','flat'])if(Number.isFinite(defenses?.[kind]?.[field]))defenses[kind][field]*=.5;
  out.resistanceImportVersion=1;
 }
 if(out.stats&&out.durabilityImportVersion!==1){
  if(Number.isFinite(out.stats.hp))out.stats.hp=Math.round(out.stats.hp*1.5/100)*100+1000;
  out.durabilityImportVersion=1;
 }
 if(out.stats&&out.energyImportVersion!==1){
  if(Number.isFinite(out.stats.en))out.stats.en*=1.5;
  out.energyImportVersion=1;
 }
 return out;
}
function rewrite(value,names){
 if(typeof value==='string')return names[value]??value;
 if(Array.isArray(value))return value.map(v=>rewrite(v,names));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,rewrite(v,names)]));
 return value;
}
export function compileArmaments(source,armory){
 armory=prepareEquipment(prepareShields(clone(armory),source));
 validateBindings(armory);
 armory=resolveWeaponTemplates(armory);
 for(const [key,e]of Object.entries(armory.weapons))if(!Number.isFinite(e.weapon.costIncrement??0)||(e.weapon.costIncrement??0)<0)throw Error(`${key}: invalid weapon COST increment`);
 for(const [id,w]of [...Object.entries(armory.weapons).map(([id,e])=>[id,e.weapon]),...Object.entries(armory.shields)]){normalizeEquipmentPenalties(w);for(const key of ['boostSpeedPenalty','turnSpeedPenalty'])if(!Number.isFinite(w[key]))throw Error(`${id}: invalid carrying slowdown ${key}`);}
 for(const [id,e]of Object.entries(armory.weapons))for(const key of ['boostLungeSpeedPercent','boostLungeHeat'])if(e.weapon[key]!=null&&(!Number.isFinite(e.weapon[key])||e.weapon[key]<0))throw Error(`${id}: invalid ${key}`);
 for(const [id,s]of Object.entries(armory.shields||{})){
  if(!Number.isFinite(s.hp)||s.hp<0)throw Error(`${id}: invalid shield HP`);
  for(const key of ['width','length'])if(!Number.isFinite(s.hitbox?.[key])||s.hitbox[key]<=0)throw Error(`${id}: invalid shield hitbox`);
  for(const d of Object.values(s.defenses||{}))for(const key of ['percent','flat'])if(!Number.isFinite(d[key])||d[key]<0)throw Error(`${id}: invalid shield defense`);
 }
 const output=clone(source);output.shieldLibrary=clone(armory.shields);output.roster={...clone(armory.roster||{}),...output.roster};if(armory.music){output.music=clone(armory.music.battle);output.menuMusic=clone(armory.music.menu);}const models=[output,...Object.values(output.roster||{})];
 for(const model of models){
  const id=model.unit.id,c=armory.units[id],profile=armory.profiles[id];
  if(model.unit.code)model.unit.code=model.unit.code.replaceAll("-","_");
  if(!c||!profile)throw Error(`Missing unit armament configuration: ${id}`);
  model.unit.layers=clone(profile.layers);model.unit.materials.textures=clone(profile.materials);model.animations=clone(profile.animations);
  if(c.attributes){const attributes=projectWarAttributes(c.attributes);if(attributes.duel)attributes.duel={...model.unit.duel,...attributes.duel};Object.assign(model.unit,attributes,{id});}
  if(model.unit.abilities?.some(s=>s.id==='hover_movement')&&!model.unit.layers.some(l=>/HoverMove/i.test(l.texture||''))){
   model.unit.layers.push({name:'SkillHover',bone:'Pelvis',texture:'HoverMove_1.png',order:0,scale:.35,offset:{x:0,y:-5},alpha:.5,frames:6,frameFps:10,visibleWhen:{moving:true,onLand:true}});
   model.unit.materials.textures['HoverMove_1.png']='@/units/MS_09/textures/HoverMove_1.png';
  }
  if(c.shieldId){
   const shield=armory.shields?.[c.shieldId];if(!shield)throw Error(`${id}: unknown shield ${c.shieldId}`);
   model.unit.shield={id:c.shieldId,hp:shield.hp,defenses:clone(shield.defenses)};
   for(const layer of model.unit.layers){if(!layer.visibleWhen?.shieldVisible)continue;
    const key=c.shieldBindings?.[layer.texture]||c.shieldId,entry=armory.shields[key];if(!entry)throw Error(`${id}: unknown shield binding ${key}`);
    layer.shieldId=key;layer.shieldHitbox=clone(entry.hitbox);
   }
  }
  if(c.mobility)model.unit.mobility=clone(c.mobility);
  model.shieldLibrary=output.shieldLibrary;
  model.shieldEquipment={default:Object.hasOwn(c,'defaultShield')?c.defaultShield:c.shieldId||null,candidates:[...new Set(c.shieldCandidates||[c.shieldId].filter(Boolean))]};
  for(const key of [model.shieldEquipment.default,...model.shieldEquipment.candidates].filter(Boolean)){
   const s=armory.shields[key];if(!s?.art)throw Error(`${id}: unknown shield ${key}`);
   model.unit.materials.textures['Shield_'+key]='@/'+s.art;
   if(s.loadedArt)model.unit.materials.textures['Shield_'+key+'_Loaded']='@/'+s.loadedArt;
   if(s.phaseArt)model.unit.materials.textures['Shield_'+key+'_PS']='@/'+s.phaseArt;
  }
  model.unit.wip=!!c.wip;
  model.unit.defaultWeaponKit=c.acquisitionPreset?'__preset_player':c.kits[0].id;
  model.unit.aiWeaponKits=c.aiPresets?(c.aiPresets.length?c.aiPresets.map((_,i)=>'__preset_ai_'+i):[model.unit.defaultWeaponKit]):c.kits.map(k=>k.id);
  stripTurnBasedStats(model.unit.stats);
  const fixedWeapon=key=>{
   const e=unitWeaponEntry(armory,key,id);
   if(!e||e.mountType==='handheld')throw Error(`${id}: invalid fixed weapon binding ${key}`);
   Object.assign(model.animations,clone(e.presentation.animations));
   return clone(e.weapon);
  };
  if(c.actions)model.skills=c.actions.map(fixedWeapon);
  const allowed=new Set(c.allowedWeapons);
  for(const key of allowed)if(!armory.weapons[key]||armory.weapons[key].mountType!=='handheld')throw Error(`${id}: unknown handheld weapon ${key} (fixed weapons cannot be shared)`);
  const slots=new Map([...Object.entries(c.fixedSlots).map(([slot,w])=>[Number(slot),fixedWeapon(w)])]);
  const keys=new Map(),used=new Set();
  for(const [slot,key]of Object.entries(c.fixedSlots)){const e=armory.weapons[key];if(e&&(!e.compatibleUnits?.includes(id)||e.presentation.layers.some(l=>l.ammoWeapon))){keys.set(Number(slot),key);used.add(key);}}
  for(const [slot,key] of Object.entries(c.handheldSlots)){
   if(slots.has(Number(slot))&&!(Number(slot)===0&&slots.get(0).id.startsWith('Common_Cqb')))throw Error(`${id}: slot ${slot} is occupied by a fixed weapon`);
   if(!allowed.has(key)||!armory.weapons[key])throw Error(`${id}: weapon not allowed: ${key}`);
   if(Number(slot)===0&&armory.weapons[key].weapon.type!=='melee'&&!armory.weapons[key].weapon.projectile?.tether)throw Error(`${id}: slot 0 is melee; other slots are ranged`);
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
  const removed=new Set();for(const key of nativeKeys)if(!used.has(key)&&armory.weapons[key].mountType==='handheld')for(const l of unitWeaponEntry(armory,key,id).presentation.layers)removed.add(l.name);
  model.unit.layers=model.unit.layers.filter(l=>!removed.has(l.name));
  const customized=JSON.stringify(c.handheldSlots)!==JSON.stringify(profile.originalSlots)||JSON.stringify(c.kitMelee)!==JSON.stringify(profile.originalKitMelee)||JSON.stringify(c.kitSlots)!==JSON.stringify(profile.originalKitSlots)||JSON.stringify(c.kits)!==JSON.stringify(profile.originalKits)||JSON.stringify(c.kitMainSlots)!==JSON.stringify(profile.originalKitMainSlots);
  const prepared=new Map();
  for(const key of used){
   const entry=unitWeaponEntry(armory,key,id);let weapon=clone(entry.weapon);
   const native=nativeKeys.has(key);
   const weaponSlots=[...keys].filter(([,v])=>v===key).map(([slot])=>slot);
   const kits=c.kits.filter(k=>c.kitMelee[k.id]===key||(!c.kitMelee[k.id]&&keys.get(0)===key)||(c.kitMainSlots[k.id]||[0,c.kitSlots[k.id]]).some(slot=>slot!==0&&weaponSlots.includes(slot))||(c.kitEquipment?.[k.id]||[]).some(e=>e.key===key)).map(k=>k.id);
   if(native){
    Object.assign(model.animations,clone(entry.presentation.animations));
    for(const layer of entry.presentation.layers){
     const index=model.unit.layers.findIndex(l=>l.name===layer.name);
     if(index>=0){const old=model.unit.layers[index],next=clone(layer);if(old.texture===next.texture&&old.visibleWhen?.heldWeapon&&next.visibleWhen?.heldWeapon)next.visibleWhen.heldWeapon=[...new Set([old.visibleWhen.heldWeapon,next.visibleWhen.heldWeapon].flat())];model.unit.layers[index]=next;}else model.unit.layers.push(clone(layer));
     model.unit.materials.textures[layer.texture]='@/'+entry.presentation.textures[layer.texture];
    }
   }
   if(native&&(customized||entry.sharedMelee)){
    const names=new Set(entry.presentation.layers.map(l=>l.name));
    for(const layer of model.unit.layers)if(names.has(layer.name))layer.visibleWhen={...layer.visibleWhen,kit:[...new Set([...(layer.visibleWhen?.kit||[]),...kits])]};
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
   // Attack-only body replacements have no extra layer, but still need preloading.
   for(const [layer,texture] of Object.entries(entry.weapon.attackTextures||{})){
    const file=entry.presentation.textures[texture];if(!file)throw Error(`${id}/${key}: missing attack texture ${texture}`);
    const name=`Attack_${key}_${texture}`;model.unit.materials.textures[name]='@/'+file;
    weapon.attackTextures??={};weapon.attackTextures[layer]=name;
   }
   prepared.set(key,weapon);
  }
  // Shield art is equipment, even when the native layer also names a weapon.
  for(const native of profile.layers.filter(l=>l.visibleWhen?.shieldVisible)){
   const layer=clone(native),shield=armory.shields[c.shieldBindings?.[layer.texture]||c.shieldId];
   layer.visibleWhen={shieldVisible:true,...(native.visibleWhen?.phaseShiftActive!==undefined?{phaseShiftActive:native.visibleWhen.phaseShiftActive}:{})};layer.hidden=false;if(shield)layer.shieldHitbox=clone(shield.hitbox);
   const index=model.unit.layers.findIndex(l=>l.name===native.name);if(index>=0)model.unit.layers[index]=layer;else model.unit.layers.push(layer);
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
   ids.push(...(c.kitSecondarySlots?.[kit.id]||[]).filter(s=>!model.weapons[s].disabled).map(s=>model.weapons[s].id));
   ids.push(...model.skills.map(w=>w.id));
   return {...clone(kit),weapons:[...new Set(ids)]};
  });
  for(const w of model.weapons)if(w.availability?.mergedInto||/_Fake$/.test(w.id))w.disabled=true;
  for(const slot of c.formOnlySlots||[])model.weapons[slot].disabled=true;
  model.kitSecondarySlots={};model.kitMainSlots??={};
  for(const kit of c.kits){
   const old=c.kitMainSlots[kit.id]||[0,c.kitSlots[kit.id]];
   const fixed=[...new Set([2,...old,...(c.kitSecondarySlots?.[kit.id]||[])])].filter(slot=>slot>0&&c.fixedSlots[slot]&&armory.weapons[c.fixedSlots[slot]].mountType==='fixed'&&!model.weapons[slot].disabled);
   model.kitSecondarySlots[kit.id]=fixed;
   model.kitMainSlots[kit.id]=old.filter(slot=>!fixed.includes(slot));
   if(!model.kitMainSlots[kit.id].length)model.kitMainSlots[kit.id]=[0];
   model.kitSlots[kit.id]=model.kitMainSlots[kit.id].includes(c.kitSlots[kit.id])?c.kitSlots[kit.id]:model.kitMainSlots[kit.id].find(slot=>slot>0)??0;
  }
 }
 applyEquipment(output,armory);
 for(const m of [output,...Object.values(output.roster)]){
  const c=armory.units[m.unit.id],profile=armory.profiles[m.unit.id],native=new Set([...Object.values(profile.originalSlots),...Object.values(profile.originalKitMelee)]),bindings={...c.fixedSlots,...c.handheldSlots};
  m.loadoutLibrary={};m.weaponLoadouts={};m.shieldWeaponSlots=clone(c.shieldWeaponSlots||[]);m.weaponReplacements=clone(c.mainWeaponSlots||{});m.secondaryReplacements=clone(c.secondaryWeaponSlots||{});m.transformSecondaryReplacements=clone(c.transformedSecondaryWeaponSlots||{});m.equipmentVisualGroups=clone(c.equipmentVisualGroups||[]);
  const add=(key,w,slot=null)=>{const e=unitWeaponEntry(armory,key,m.unit.id);if(!e||!w)return;const prefix=`Armory_${key.replace(/[^a-zA-Z0-9_]/g,'_')}`;m.loadoutLibrary[key]={weapon:clone(w),slot,portable:e.mountType==='handheld',replaceable:true,layers:e.presentation.layers.map(l=>native.has(key)?l.name:`${prefix}_${l.name}`)};};
  for(const[slot,key]of Object.entries(bindings))add(key,m.weapons[Number(slot)],Number(slot));
  for(const[kit,key]of Object.entries(c.kitMelee))add(key,m.kitMelee?.[kit]||m.weapons[0],m.weapons[0]?.id===m.kitMelee?.[kit]?.id?0:null);
  for(const key of new Set([...(c.actions||[]),...Object.values(c.kitEquipment||{}).flat().filter(r=>/^Common_Push/.test(armory.weapons[r.key].weapon.id)).map(r=>r.key)])){const slot=m.weapons.findIndex(w=>w.actionWeapon&&w.id===armory.weapons[key].weapon.id);add(key,slot>=0?m.weapons[slot]:armory.weapons[key].weapon,slot>=0?slot:null);}
  for(const kit of c.kits){const rows=c.kitEquipment?.[kit.id];const keys=(role,slots)=>rows?rows.filter(r=>r.role===role).sort((a,b)=>a.order-b.order).map(r=>r.key):slots.map(slot=>slot===0?(c.kitMelee[kit.id]||bindings[slot]):bindings[slot]);
   m.weaponLoadouts[kit.id]={mainOrders:rows?.filter(r=>r.role==='primary').sort((a,b)=>a.order-b.order).map(r=>r.order),secondaryOrders:rows?.filter(r=>r.role==='secondary').sort((a,b)=>a.order-b.order).map(r=>r.order),main:keys('primary',m.kitMainSlots[kit.id]),secondary:keys('secondary',m.kitSecondarySlots[kit.id]),actions:rows?rows.filter(r=>r.role==='action').map(r=>r.key):(c.actions||[])};
  }
  m.transformLoadouts={};m.transformReplacements=clone(c.transformedWeaponSlots||{});
  for(const [kit,rows]of Object.entries(c.transformedEquipment||{})){
   const ordered=role=>rows.filter(r=>r.role===role).sort((a,b)=>a.order-b.order);
   m.transformLoadouts[kit]={main:ordered('primary').map(r=>r.key),mainOrders:ordered('primary').map(r=>r.order),secondary:ordered('secondary').map(r=>r.key),secondaryOrders:ordered('secondary').map(r=>r.order),actions:[]};
  }
  const defaultForm=m.transformLoadouts[m.unit.defaultWeaponKit]||Object.values(m.transformLoadouts)[0];
  if(defaultForm)for(const kit of c.kits)if(!m.transformLoadouts[kit.id])m.transformLoadouts[kit.id]=clone(defaultForm);
  m.weaponAliases=Object.fromEntries(Object.entries(armory.aliases||{}).filter(([,key])=>m.loadoutLibrary[key]));
 }

 // Dedicated subdued mortar effects: shared bazooka/cannon assets stay unchanged.
 for(const model of [output,...Object.values(output.roster)])for(const w of model.weapons){if(!w.mortar)continue;
  const quiet=id=>{if(!id||!output.effects[id])return id;const key='Mortar_Subdued_'+id;output.effects[key]={...structuredClone(output.effects[id]),alpha:(output.effects[id].alpha??1)*.5,noGlow:true,scaleFrom:output.effects[id].scaleFrom*.85,scaleTo:output.effects[id].scaleTo*.85};return key;};
  w.hitEffect=quiet(w.hitEffect);w.muzzleEffects=(w.muzzleEffects||[]).map(quiet);
  w.projectile.alpha=Math.min(w.projectile.alpha??1,.5);w.projectile.tracer=false;delete w.projectile.trail;
 }
 return output;
}
