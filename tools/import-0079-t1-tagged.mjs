import {referenceWeaponKey,alignReferenceWeapon} from '../public/import-weapon-reference.js';
import fs from 'node:fs';import path from 'node:path';import {registerModel} from './register-armaments.mjs';
const source='F:/ProjectGreed',target='public/assets',read=p=>JSON.parse(fs.readFileSync(p)),data=read(target+'/rgm79.json'),definitions=read(source+'/assets/weapons.json').definitions,effects=read(source+'/assets/effects/effects.json'),tree=read(source+'/shared/development-tree.json');
const merge=(a,b)=>{const out=structuredClone(a||{});for(const [k,v] of Object.entries(b||{}))out[k]=v&&typeof v==='object'&&!Array.isArray(v)?merge(out[k],v):v;return out;};
const copy=(src,dest)=>{fs.mkdirSync(path.dirname(target+'/'+dest),{recursive:true});fs.copyFileSync(src,target+'/'+dest);};
for(const file of ['Grenade_2.png','Mortar_1.png'])copy(source+'/assets/ui/weapon-icons/'+file,'ui/weapon-icons/'+file);
const candidates=fs.readdirSync(source+'/assets/units').filter(id=>{const p=source+'/assets/units/'+id+'/unit.json';if(!fs.existsSync(p))return false;const u=read(p);return u.tags?.includes('0079T1')&&u.unitTags?.includes('MS')&&!u.formOnly&&!/_ModeB$|_BPart$/.test(id);}),manifest={era:'UC_0079_T1',source:'ProjectGreed source era tags',units:[],added:[]};
const known=new Set(['RGM_79','MS_06F','RGM_79_G','MS_09','RX_78_1','MS_14A','RX_77_2']),templates=[data,...Object.values(data.roster)].flatMap(m=>m.weapons).filter(w=>!w.disabled);
for(const id of candidates){
 const dir=`${source}/assets/units/${id}`;if(!fs.existsSync(dir+'/unit.json'))continue;const unit=read(dir+'/unit.json');manifest.units.push(id);if(fs.existsSync('data/armaments/units/'+id+'.json'))continue;if(known.has(id))continue;
 copy(dir+'/unit.json',`units/${id}/source-unit.json`);const animations={};for(const [name,file] of Object.entries(unit.animations)){animations[name]=read(path.resolve(dir,file));copy(path.resolve(dir,file),`animations/${id}/${name}.json`);}
 for(const file of Object.values(unit.materials.textures))copy(path.resolve(dir,file),`units/${id}/${file}`);
 const weapon=(id)=>{const ref=unit.weapons[id],native=merge(definitions[ref.ref],ref.overrides);for(const key of ref.remove||[])delete native[key];
  const template=templates.find(w=>w.category===native.category&&w.type===native.type)||templates.find(w=>w.type===native.type)||data.weapons[1];
  const w={...structuredClone(template),...native,id,tuning:{...template.tuning},icon:native.category==='mortar'?'ui/weapon-icons/Mortar_1.png':/^Common_Grenade_/.test(id)?'ui/weapon-icons/Grenade_2.png':template.icon,balanceStatus:'placeholder'};
  if(w.clip&&!animations[w.clip])w.clip='Common_Idle';
  w.damagePerShot=w.type==='melee'?5000:1500;w.damageComponents={[w.type==='melee'?'melee':w.type==='beam'?'beam':'shell']:w.damagePerShot};w.nativePayload={...w.nativePayload,DpDamage:300};
  w.en=10;w.energyMode=w.type==='melee'?'none':w.type==='beam'?'heat':/Vulcan/.test(id)?'free':'magazine';w.energyCost=w.energyMode==='heat'?10:0;w.reloadEnergy=w.energyMode==='magazine'?30:0;w.infiniteAmmo=w.energyMode!=='magazine';
  if(w.energyMode==='heat')w.heat={perShot:30,recovery:7.5,overheatRecovery:10};else delete w.heat;
  w.tuning.magazine=w.infiniteAmmo?0:w.category==='missile'?3:w.category==='machine_gun'?25:5;w.tuning.reload=w.infiniteAmmo?0:2;w.tuning.interval=w.category==='machine_gun'?.15:1;w.tuning.windup=0;
  w.muzzle=native.muzzle||{bone:'Body',offset:{x:0,y:12}};
  if(w.type==='melee')w.combos=[{...structuredClone(data.weapons[0].combos[0]),clip:w.clip||'Common_Melee_A',beamDamage:0,cqbDamage:5000,dpDamage:300}];
  if(w.projectile){w.projectile={...w.projectile,trail:structuredClone(template.projectile?.trail||data.weapons[3].projectile.trail)};w.tuning.speed=1200;w.tuning.range=1500;if(w.category==='missile'){w.lockSeconds=2;w.projectile.homingTurnRate=2.8;}for(const file of [w.projectile.texture])if(file)copy(path.resolve(dir,file),file.replace('../../',''));}
  if(w.sound?.file)copy(path.resolve(dir,w.sound.file),w.sound.file.replace('../../',''));
  for(const key of [w.hitEffect,...(w.muzzleEffects||[]),...(w.attack?.steps||[]).flatMap(s=>s.swingEffects||[])].filter(Boolean)){const e=effects[key];if(!e)continue;data.effects[key]={...e,duration:e.duration??(e.endFrame-e.startFrame+1)/e.fps};copy(path.join(source,'assets/effects',e.texture),'effects/'+e.texture);for(const s of e.sounds||[])copy(path.resolve(source,'assets/effects',s.file),s.file.replace('../',''));}
  const reference=referenceWeaponKey(w),file=reference&&'data/armaments/weapons/'+reference+'.json';if(file&&fs.existsSync(file))alignReferenceWeapon({weapon:w},read(file));
  return w;
 };
 const all=Object.keys(unit.weapons).map(weapon),melee=all.find(w=>w.type==='melee'&&w.slot!=='skill')||{...structuredClone(data.roster.RX_77_2.weapons[0]),clip:animations.Common_Melee_B?'Common_Melee_B':'Common_Idle',combos:[{...data.weapons[0].combos[0],clip:animations.Common_Melee_B?'Common_Melee_B':'Common_Idle'}]};
 const primary=all.filter(w=>w.slot==='primary'&&w.type!=='melee'),secondary=all.find(w=>w.slot!=='primary'&&w.slot!=='skill'&&w.type!=='melee');
 if(!primary.length){const fallback=all.find(w=>w.type!=='melee');if(fallback){fallback.slot='primary';primary.push(fallback)}else primary.push({...structuredClone(JSON.parse(fs.readFileSync('data/armaments/weapons/Empty.json')).weapon),id:'Empty',slot:'primary'});}
 const empty=structuredClone(data.roster.MS_06F.weapons[2]);const weapons=[melee,primary[0],secondary&&secondary!==primary[0]?secondary:empty,...primary.slice(1)];
 const kits=(unit.weaponKits||[]).filter(k=>k.weapons.some(id=>primary.some(w=>w.id===id)));if(!kits.length)kits.push({id:'standard',name:'标准套件',cost:0,weapons:[primary[0].id,melee.id]});unit.weaponKits=kits;
 const kitSlots={},kitMainSlots={};for(const k of kits){const slots=weapons.flatMap((w,i)=>i!==0&&i!==2&&k.weapons.includes(w.id)?[i]:[]);kitSlots[k.id]=slots[0]??1;kitMainSlots[k.id]=[0,...(slots.length?slots:[1])].slice(0,5);k.cost=0;}
 const native=unit.sourceStats||{};unit.stats={...unit.stats,hp:native.hp||unit.stats.hp||1000,en:native.enBeforeReduction||unit.stats.en||100,cost:Math.max(25,Math.round((native.unitLevel||250)/100)*25)};unit.boostCapacity=115;unit.mobility=structuredClone(data.unit.mobility);unit.duel=structuredClone(data.unit.duel);unit.combatRole='general';unit.balanceSource='ProjectGreed';unit.balanceStatus='placeholder';unit.rig={version:1,space:'legacy-model',animationSpace:'legacy-model'};unit.shield={...unit.shield,hp:unit.shield?10000:0};
 for(const key of ['Common_Idle','OnMoving','OnMovingWalk','OnMovingReversing','Guard','Common_Dead','Common_Stun','Common_Daze','Common_Stagger'])animations[key]??=structuredClone(data.animations[key]);
 const skills=all.filter(w=>w.slot==='skill');if(!skills.length)skills.push(structuredClone(data.skills[0]));
 const tags=unit.unitTags||[],type=tags.includes('Ship')?'ship':tags.includes('Aircraft')?'aircraft':tags.includes('Tank')||tags.includes('Vehicle')?'tank':null; if(type){unit.vehicleController={type,turrets:unit.stats.visualTurrets||unit.stats.modules||[],flightHeight:type==='aircraft'?30:0,inertia:type==='ship'?1.2:type==='aircraft'?.25:.15};unit.presentation={...unit.presentation,movement:type};if(type==='tank')unit.boostCapacity=0;}
 const model={unit,animations,weapons,skills:skills.slice(0,1),kitSlots,kitMainSlots,kitMelee:{}};registerModel(model);data.roster[id]=model;manifest.added.push(id);
}
fs.writeFileSync(target+'/rgm79.json',JSON.stringify(data,null,2)+'\n');fs.writeFileSync('data/armaments/0079-t1-tag-import.json',JSON.stringify(manifest,null,2)+'\n');console.log(`T1 MS ${manifest.units.length}; added ${manifest.added.length}`);
