import fs from 'node:fs';import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),dir=path.join(root,'data/armaments');
if(fs.readdirSync(path.join(dir,'weapons')).length)throw Error('Armory already exists; extraction must not overwrite managed definitions');
const data=JSON.parse(fs.readFileSync(path.join(root,'public/assets/rgm79.json')));
const save=(file,value)=>fs.writeFileSync(path.join(dir,file),JSON.stringify(value,null,2)+'\n');
const models=[data,...Object.values(data.roster)],entries=new Map();
function handheld(w){return w.changeHeldWeapon&&!w.disabled&&!w.id.startsWith('Common_Cqb');}
function strings(value,result=new Set()){if(typeof value==='string')result.add(value);else if(value&&typeof value==='object')for(const v of Object.values(value))strings(v,result);return result;}
for(const model of models){
 const id=model.unit.id,config={unit:id,allowedWeapons:[],handheldSlots:{},fixedSlots:{},kitMelee:{},kits:structuredClone(model.unit.weaponKits),kitSlots:model.kitSlots,kitMainSlots:model.kitMainSlots||{}};
 for(const kit of config.kits)delete kit.weapons;
 const native={layers:model.unit.layers,materials:model.unit.materials.textures,animations:model.animations,originalSlots:{},originalKitMelee:{},originalKitSlots:model.kitSlots,originalKits:config.kits,originalKitMainSlots:model.kitMainSlots||{}};
 function add(w){
  let key=w.id;
  if(entries.has(key)&&JSON.stringify(entries.get(key).weapon)!==JSON.stringify(w))key+='@'+id;
  if(!entries.has(key)){
   const display=w.displayIndex;
   const candidates=model.unit.layers.filter(l=>l.name===w.muzzle?.layer||w.muzzle?.mounts?.some(m=>m.layer===l.name)||l.name===w.id||(w.type==='melee'&&!l.name.startsWith('Body_')&&l.visibleWhen?.weaponDisplayIndex===display&&(!l.visibleWhen.heldWeapon||l.visibleWhen.heldWeapon===w.id)&&!l.texture.startsWith(id+'_'))||l.visibleWhen?.heldWeapon===w.id);
   const textures=new Set(candidates.map(l=>l.texture));
   const layers=model.unit.layers.filter(l=>candidates.includes(l)||(textures.has(l.texture)&&typeof l.visibleWhen?.weaponDisplayIndex==='object'));
   const clips=Object.fromEntries([...strings(w)].filter(k=>model.animations[k]).map(k=>[k,model.animations[k]]));
   const entry={id:key,name:w.name,sourceUnit:id,weapon:w,presentation:{layers,animations:clips,textures:{}}};
   for(const texture of textures){
    const source=path.join(root,'public/assets/units',id,model.unit.materials.textures[texture]);
    const target=`weapons/${key}/${texture}`;fs.mkdirSync(path.dirname(path.join(root,'public/assets',target)),{recursive:true});fs.copyFileSync(source,path.join(root,'public/assets',target));entry.presentation.textures[texture]=target;
   }
   entries.set(key,entry);save(`weapons/${key}.json`,entry);
  }
  if(!config.allowedWeapons.includes(key))config.allowedWeapons.push(key);
  return key;
 }
 for(const [slot,w] of model.weapons.entries()){
  if(handheld(w)){const key=add(w);config.handheldSlots[slot]=key;native.originalSlots[slot]=key;}
  else config.fixedSlots[slot]=w;
 }
 for(const [kit,w] of Object.entries(model.kitMelee||{})){
  if(handheld(w)){config.kitMelee[kit]=add(w);native.originalKitMelee[kit]=config.kitMelee[kit];}
 }
 save(`units/${id}.json`,config);save(`profiles/${id}.json`,native);
}
console.log(`Extracted ${entries.size} handheld weapon definitions and ${models.length} unit permissions`);
