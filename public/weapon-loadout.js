import {bindingAvailable} from './equipment-bindings.js';
import {shieldWeaponAvailable,shieldSlotCandidates} from './shield-weapons.js';
import {equipmentPenalties} from './equipment-penalties.js';
import {applyShield} from './shield-equipment.js';
﻿// Legacy kit names remain only as migration/network identifiers.
export function loadoutSpec(base,token){
 const custom=typeof token==='string'&&token.startsWith('slots:');let legacy=token,keys,options={};
 if(custom){try{const value=JSON.parse(token.slice(6));if(!Array.isArray(value)||(value.length!==2&&value.length!==3)||!Array.isArray(value[1]))return null;[legacy,keys,options={}]=value;if(!options||typeof options!=='object'||Array.isArray(options))return null;}catch{return null;}}
 if(keys)keys=keys.map(k=>base.weaponAliases?.[k]||k);
 const defaults=base.weaponLoadouts?.[legacy];if(!defaults)return null;
 if(!keys)keys=defaults.main;else if(keys.length<defaults.main.length)keys=[...keys,...defaults.main.slice(keys.length)];
 if(keys.length!==defaults.main.length||new Set(keys).size!==keys.length)return null;
 if(keys.some((key,i)=>!replacementKeys(base,defaults.main[i],i,defaults.mainOrders?.[i]).includes(key)))return null;
 const shield=Object.hasOwn(options,'shield')?options.shield:base.shieldEquipment?.default||null;
 if(shield!==null&&!base.shieldEquipment?.candidates.includes(shield)&&shield!==base.shieldEquipment?.default)return null;
 const formDefaults=base.transformLoadouts?.[legacy],formKeys=options.formMain||formDefaults?.main;
 if(formDefaults&&(!Array.isArray(formKeys)||formKeys.length!==formDefaults.main.length||new Set(formKeys).size!==formKeys.length||formKeys.some((key,i)=>!replacementKeys(base,formDefaults.main[i],i,formDefaults.mainOrders?.[i],true).includes(key))))return null;
 const secondary=options.secondary||defaults.secondary,formSecondary=options.formSecondary||formDefaults?.secondary;
 const validSecondary=(values,d,form)=>Array.isArray(values)&&values.length===d.secondary.length&&new Set(values).size===values.length&&values.every((key,i)=>secondaryReplacementKeys(base,d.secondary[i],d.secondaryOrders?.[i]??i+1,form).includes(key));
 if(!validSecondary(secondary,defaults,false)||formDefaults&&!validSecondary(formSecondary,formDefaults,true))return null;
 if(new Set([...keys,...secondary]).size!==keys.length+secondary.length)return null;
 if(formDefaults&&new Set([...formKeys,...formSecondary]).size!==formKeys.length+formSecondary.length)return null;
 return {legacy,keys,defaults:{...defaults,secondary},options,shield,formDefaults:formDefaults?{...formDefaults,secondary:formSecondary}:null,formKeys};
}
export function replacementKeys(base,key,index,order=index+1,transformed=false){const entry=base.loadoutLibrary?.[key];if(!entry)return [];if(!entry.portable&&!entry.replaceable)return [key];const configured=(transformed?base.transformReplacements:base.weaponReplacements)?.[order-1]||[];return [...new Set([key,...configured,...shieldSlotCandidates(base,'primary',order,transformed)])].filter(k=>base.loadoutLibrary[k]?.portable||base.loadoutLibrary[k]?.replaceable);}
export function secondaryReplacementKeys(base,key,order,transformed=false){return [...new Set([key,...((transformed?base.transformSecondaryReplacements:base.secondaryReplacements)?.[order-1]||[]),...shieldSlotCandidates(base,'secondary',order,transformed)])].filter(k=>base.loadoutLibrary?.[k]);}
export function replaceSecondaryWeapon(base,token,index,key,transformed=false){const spec=activeLoadoutSpec(base,token,transformed);if(!spec||!secondaryReplacementKeys(base,(transformed?base.transformLoadouts:base.weaponLoadouts)[spec.legacy].secondary[index],spec.defaults.secondaryOrders?.[index]??index+1,transformed).includes(key))throw Error('该盾牌武装不可用');const secondary=[...spec.defaults.secondary];secondary[index]=key;const normal=loadoutSpec(base,token),value='slots:'+JSON.stringify([normal.legacy,normal.keys,{...normal.options,[transformed?'formSecondary':'secondary']:secondary}]);if(!loadoutSpec(base,value))throw Error('不能重复装备同一武器');if(!bindingAvailable(base,key,activeLoadoutSpec(base,value,transformed)))throw Error('缺少绑定装备');return value;}
export function activeLoadoutSpec(base,token,transformed=false){const spec=loadoutSpec(base,token);return spec&&transformed&&spec.formDefaults?{...spec,keys:spec.formKeys,defaults:spec.formDefaults}:spec;}
export function replaceMainWeapon(base,token,index,key,transformed=false){const spec=activeLoadoutSpec(base,token,transformed);if(!spec||!replacementKeys(base,spec.defaults.main[index],index,spec.defaults.mainOrders?.[index],transformed).includes(key))throw Error('该槽位不能装备此武器');const keys=[...spec.keys];keys[index]=key;const normal=loadoutSpec(base,token);const value='slots:'+JSON.stringify([spec.legacy,transformed?normal.keys:keys,transformed?{...spec.options,formMain:keys}:spec.options]);if(!loadoutSpec(base,value))throw Error('不能重复装备同一武器');if(!bindingAvailable(base,key,activeLoadoutSpec(base,value,transformed)))throw Error('缺少绑定装备');return value;}
export function equipmentName(base,token){const spec=loadoutSpec(base,token);return spec?spec.keys.map(k=>base.loadoutLibrary[k].weapon.name).join(' / '):'主武器配置';}
export function equipmentCost(base,token){const spec=loadoutSpec(base,token);if(!spec)return null;return [...spec.keys,...spec.defaults.secondary,...spec.defaults.actions].reduce((sum,k)=>sum+(shieldWeaponAvailable(base,k,spec.shield,spec)?base.loadoutLibrary[k]?.weapon.costIncrement||0:0),bindingAvailable(base,spec.shield,spec,true)?base.shieldLibrary?.[spec.shield]?.costIncrement||0:0);}
export function equippedModel(base,token,transformed=false){const spec=activeLoadoutSpec(base,token,transformed);if(!spec)return null;
 const weapons=[...base.weapons],indices=new Map();for(const [key,entry]of Object.entries(base.loadoutLibrary)){if(!entry.weapon.tuning)continue;let slot=entry.slot;if(slot==null||weapons[slot]?.id!==entry.weapon.id){slot=weapons.length;weapons.push(entry.weapon);}indices.set(key,slot);}
 const melee=spec.keys.find(k=>base.loadoutLibrary[k].weapon.type==='melee');if(melee){weapons[0]=base.loadoutLibrary[melee].weapon;for(const k of spec.keys)if(k!==melee&&indices.get(k)===0){indices.set(k,weapons.length);weapons.push(base.loadoutLibrary[k].weapon);}indices.set(melee,0);}
 const main=spec.keys.map(k=>indices.get(k)),selected=new Set([...spec.keys,...spec.defaults.secondary,...spec.defaults.actions].filter(k=>bindingAvailable(base,k,spec)));
 const layers=base.unit.layers.map(original=>{const owners=Object.entries(base.loadoutLibrary).filter(([,e])=>e.portable&&(e.layers.includes(original.name)||original.visibleWhen?.heldWeapon?.not===e.weapon.id||original.name===e.weapon.id+"_NotUsing")).map(([k])=>k);const layer={...original,visibleWhen:{...original.visibleWhen}};
 if(owners.length){const equipped=owners.filter(k=>selected.has(k));if(!equipped.length)layer.hidden=true;else {delete layer.visibleWhen.kit;if(layer.visibleWhen.heldWeapon&&!layer.visibleWhen.heldWeapon.not){const ids=[...new Set(equipped.map(k=>base.loadoutLibrary[k].weapon.id))];layer.visibleWhen.heldWeapon=ids.length===1?ids[0]:ids;}}}
 else if(layer.visibleWhen.kit){const condition=layer.visibleWhen.kit;layer.hidden=layer.hidden||!(Array.isArray(condition)?condition.includes(spec.legacy):condition===spec.legacy);delete layer.visibleWhen.kit;}
 return layer;});
 for(const group of base.equipmentVisualGroups||[]){const active=group.variants.filter(v=>v.weapons.some(k=>selected.has(k))).at(-1);for(const name of group.variants.flatMap(v=>v.layers)){const layer=layers.find(l=>l.name===name);if(layer){layer.hidden=!active?.layers.includes(name);delete layer.visibleWhen.kit;}}}
 for(const [key,slot]of indices)if(!shieldWeaponAvailable(base,key,spec.shield,spec))weapons[slot]={...weapons[slot],shieldLocked:true,disabled:true};
 const penalties=[...[...selected].filter(k=>shieldWeaponAvailable(base,k,spec.shield,spec)).map(k=>equipmentPenalties(base.loadoutLibrary[k]?.weapon)),equipmentPenalties(bindingAvailable(base,spec.shield,spec,true)?base.shieldLibrary?.[spec.shield]:undefined)];
 const equipmentBoostSpeedPenalty=penalties.reduce((sum,p)=>sum+p.boostSpeedPenalty,0),equipmentTurnSpeedPenalty=penalties.reduce((sum,p)=>sum+p.turnSpeedPenalty,0);
 return applyShield({...base,equipmentBase:base,unit:{...base.unit,layers,equipmentBoostSpeedPenalty,equipmentTurnSpeedPenalty},weapons,skills:[...spec.keys,...spec.defaults.secondary].filter(k=>shieldWeaponAvailable(base,k,spec.shield,spec)&&base.loadoutLibrary[k].weapon.actionWeapon).map(k=>base.loadoutLibrary[k].weapon),kitMainSlots:{...base.kitMainSlots,[token]:main},kitSecondarySlots:{...base.kitSecondarySlots,[token]:spec.defaults.secondary.map(k=>indices.get(k))},kitSlots:{...base.kitSlots,[token]:main.find(s=>weapons[s].type!=='melee')??main[0]??0},equipmentSpec:spec},bindingAvailable(base,spec.shield,spec,true)?spec.shield:null);
}

export function replaceShield(base,token,shield){const spec=loadoutSpec(base,token);if(!spec)throw Error('Invalid equipment');if(!bindingAvailable(base,shield,{...spec,shield},true))throw Error('缺少绑定装备');const value='slots:'+JSON.stringify([spec.legacy,spec.keys,{...spec.options,shield}]);if(!loadoutSpec(base,value))throw Error('该槽位不能装备此盾牌');return value;}
