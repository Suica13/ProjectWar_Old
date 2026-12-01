import {shieldName} from './armament-info.js';
const clone=v=>structuredClone(v);
export function prepareShields(armory,source){
 armory.shields={...Object.fromEntries(Object.entries(source.shieldLibrary||{}).filter(([id,s])=>!s.variantOf||Object.hasOwn(armory.shields||{},id))),...(armory.shields||{})};
 for(const model of [source,...Object.values(source.roster||{})]){
  const c=armory.units[model.unit.id],id=c?.shieldId;
  if(id&&!armory.shields[id]&&model.unit.shield?.id===id){
   const layer=armory.profiles[model.unit.id]?.layers.find(l=>l.shieldId===id||l.visibleWhen?.shieldVisible);
   if(layer)armory.shields[id]={...clone(model.unit.shield),name:id,texture:layer.texture,hitbox:clone(layer.shieldHitbox||{width:14,length:62})};
  }
 }
 for(const [id,s]of Object.entries(armory.shields)){
  for(const [unit,p]of Object.entries(armory.profiles)){
   const layer=p.layers.find(l=>l.visibleWhen?.shieldVisible&&l.texture===s.texture),file=p.materials[s.texture];
   if(!layer||!file)continue;
   s.art=file.startsWith('@/')?file.slice(2):`units/${unit}/${file}`;s.layer=clone(layer);break;
  }
  s.id=id;s.category='shield';s.costIncrement??=0;
 }
 return armory;
}
export function applyShield(model,key){
 if(!model.shieldEquipment)return model;
 const s=key?model.shieldLibrary?.[key]:null;
 if(key&&!s)throw Error('Unknown shield '+key);
 const isShield=l=>l.visibleWhen?.shieldVisible||l.name==='Shield_PS';
 const native=model.unit.layers.filter(l=>isShield(l)&&l.visibleWhen?.phaseShiftActive!==true);
 const layers=model.unit.layers.filter(l=>!isShield(l));
 if(s){const layer=clone(native[0]||s.layer);if(layer){
  if(!model.unit.skeleton?.[layer.bone]&&!native.length)layer.bone=model.unit.skeleton?.LeftArm?'LeftArm':'Body';
  delete layer.ammoWeapon;delete layer.ammoState;layer.name=native[0]?.name||'Equipped_Shield';layer.texture='Shield_'+key;layer.shieldId=key;layer.shieldHitbox=clone(s.hitbox);layer.hidden=false;
  layer.visibleWhen={shieldVisible:true,...(s.phaseArt?{phaseShiftActive:false}:{})};layers.push(layer);
  if(s.loadedArt&&s.ammoWeapon){layer.ammoWeapon=s.ammoWeapon;layer.ammoState='empty';const loaded=clone(layer);loaded.name=layer.name+'_Loaded';loaded.texture='Shield_'+key+'_Loaded';loaded.ammoState='loaded';layers.push(loaded);}
  if(s.phaseArt){const phase=clone(layer);phase.name=layer.name+'_PS';phase.texture='Shield_'+key+'_PS';phase.visibleWhen={shieldVisible:true,phaseShiftActive:true};layers.push(phase);}
 }}
 return {...model,unit:{...model.unit,layers,shield:s?{id:key,hp:s.hp,defenses:clone(s.defenses)}:{hp:0,defenses:{}}}};
}
export function shieldEntries(library){return Object.entries(library||{}).map(([id,s])=>[id,{name:shieldName({...s,id}),mountType:'shield',weapon:{id,name:shieldName({...s,id}),category:'shield',type:'shield',icon:s.art,level:1}}]);}
