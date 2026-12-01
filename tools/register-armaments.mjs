import {importNativeMissilePresentation} from './native-missile-presentation.mjs';
import {registerImportedShield} from './register-imported-shield.mjs';
import {projectWarAttributes} from '../public/armament-compiler.js';
import {initializeWeaponDefaults} from '../public/weapon-import-defaults.js';
import fs from 'node:fs';import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),directory=path.join(root,'data/armaments');
const save=(file,v)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(v,null,2)+'\n');};
const strings=(v,s=new Set())=>{if(typeof v==='string')s.add(v);else if(v&&typeof v==='object')for(const x of Object.values(v))strings(x,s);return s;};
export function registerModel(model){
 const sourceId=model.unit.id;model.unit.id=sourceId.replaceAll('-','_');if(model.unit.code)model.unit.code=model.unit.code.replaceAll('-','_');
 const id=model.unit.id,file=path.join(directory,'units',id+'.json');if(fs.existsSync(file))return;
 const c={unit:id,wip:true,allowedWeapons:[],handheldSlots:{},fixedSlots:{},kitMelee:{},kits:structuredClone(model.unit.weaponKits),kitSlots:model.kitSlots,kitMainSlots:model.kitMainSlots||{},actions:[],attributes:{}};
 const profile={layers:model.unit.layers,materials:model.unit.materials.textures,animations:model.animations,originalSlots:{},originalKitMelee:{},originalKitSlots:model.kitSlots,originalKitMainSlots:model.kitMainSlots||{}};
 function register(w){
  importNativeMissilePresentation(w,path.join(root,'public/assets'));
  const kind=w.disabled?'empty':w.slot==='skill'?'action':w.changeHeldWeapon&&!w.id.startsWith('Common_Cqb')?'handheld':w.type==='melee'?'action':'fixed';
  if(kind==='handheld'&&w.type==='melee'){for(const f of fs.readdirSync(path.join(directory,'weapons'))){const e=JSON.parse(fs.readFileSync(path.join(directory,'weapons',f),'utf8'));if(e.sharedMelee&&e.weapon.id===w.id)return {key:e.id,kind};}}
  const existing=fs.readdirSync(path.join(directory,'weapons')).filter(f=>!f.includes('@')).map(f=>JSON.parse(fs.readFileSync(path.join(directory,'weapons',f),'utf8'))).find(e=>e.weapon.id===w.id&&((e.weapon.level||1)===(w.level||1)));
  if(existing){profile.weaponAdapters??={};profile.weaponAdapters[existing.id]={weapon:{...(existing.mountType==='handheld'?{}:{muzzle:structuredClone(w.muzzle)}),displayIndex:w.displayIndex,readyDisplayIndex:w.readyDisplayIndex}};if(existing.compatibleUnits&&!existing.compatibleUnits.includes(id)){existing.compatibleUnits.push(id);save(path.join(directory,'weapons',existing.id+'.json'),existing);}return {key:existing.id,kind:existing.mountType};}
  let key=w.id,weapon=structuredClone(w);if(kind==='fixed'){weapon.switchAnimation=false;weapon.tuning.switchTime=.1;}
  if(fs.existsSync(path.join(directory,'weapons',key+'.json')))key+='@'+id;
  const candidates=kind==='handheld'?model.unit.layers.filter(l=>l.name===w.muzzle?.layer||w.muzzle?.mounts?.some(m=>m.layer===l.name)||l.name===w.id||(w.type==='melee'&&!l.name.startsWith('Body_')&&l.visibleWhen?.weaponDisplayIndex===w.displayIndex&&(!l.visibleWhen.heldWeapon||l.visibleWhen.heldWeapon===w.id)&&!l.texture.startsWith(sourceId+'_'))||l.visibleWhen?.heldWeapon===w.id):[];
  const textures=new Set(candidates.map(l=>l.texture)),layers=model.unit.layers.filter(l=>candidates.includes(l)||(textures.has(l.texture)&&typeof l.visibleWhen?.weaponDisplayIndex==='object'));
  const entry={id:key,name:w.name||key,sourceUnit:id,mountType:kind,...(kind!=='handheld'?{compatibleUnits:[id]}:{}),weapon,presentation:{layers,animations:Object.fromEntries([...strings(w)].filter(k=>model.animations[k]).map(k=>[k,model.animations[k]])),textures:{}}};
  for(const texture of textures){const dest=`weapons/${key}/${texture}`;fs.mkdirSync(path.dirname(path.join(root,'public/assets',dest)),{recursive:true});fs.copyFileSync(path.join(root,'public/assets/units',sourceId,model.unit.materials.textures[texture]),path.join(root,'public/assets',dest));entry.presentation.textures[texture]=dest;}
  initializeWeaponDefaults(entry,JSON.parse(fs.readFileSync(path.join(directory,'templates.json'),'utf8')).importDefaults);
  save(path.join(directory,'weapons',key+'.json'),entry);return {key,kind};
 }
 for(const [slot,w] of model.weapons.entries()){if(/^Common_Push/.test(w.id))continue;const {key,kind}=register(w);if(kind==='handheld'){c.handheldSlots[slot]=key;c.allowedWeapons.push(key);profile.originalSlots[slot]=key;}else c.fixedSlots[slot]=key;}
 for(const w of model.skills){if(/^Common_Push/.test(w.id))continue;const {key}=register(w);c.actions.push(key);}

 for(const kit of c.kits)delete kit.weapons;profile.originalKits=c.kits;
 for(const key of ['name','stats','attackBonuses','defenses','shield','boostCapacity','mobility','combatRole','resistanceImportVersion','durabilityImportVersion','energyImportVersion'])if(model.unit[key]!=null)c.attributes[key]=model.unit[key];
 c.attributes={...c.attributes,...projectWarAttributes(c.attributes)};
 registerImportedShield(c,profile);
 if(sourceId!==id)profile.materials=Object.fromEntries(Object.entries(profile.materials).map(([k,v])=>[k,v.startsWith('@/')?v:path.posix.relative('units/'+id,path.posix.normalize('units/'+sourceId+'/'+v))]));
 save(file,c);save(path.join(directory,'profiles',id+'.json'),profile);
 const blueprint=structuredClone(model);blueprint.weapons=[];blueprint.skills=[];blueprint.animations={};save(path.join(directory,'roster',id+'.json'),blueprint);
}
