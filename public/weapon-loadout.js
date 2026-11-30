// Legacy kit names remain only as migration/network identifiers.
export function loadoutSpec(base,token){
 const custom=typeof token==='string'&&token.startsWith('slots:');let legacy=token,keys;
 if(custom){try{const value=JSON.parse(token.slice(6));if(!Array.isArray(value)||value.length!==2||!Array.isArray(value[1]))return null;[legacy,keys]=value;}catch{return null;}}
 if(keys)keys=keys.map(k=>base.weaponAliases?.[k]||k);
 const defaults=base.weaponLoadouts?.[legacy];if(!defaults)return null;
 if(!keys)keys=defaults.main;else if(keys.length<defaults.main.length)keys=[...keys,...defaults.main.slice(keys.length)];
 if(keys.length!==defaults.main.length||new Set(keys).size!==keys.length)return null;
 if(keys.some((key,i)=>!replacementKeys(base,defaults.main[i],i,defaults.mainOrders?.[i]).includes(key)))return null;
 return {legacy,keys,defaults};
}
export function replacementKeys(base,key,index,order=index+1){const entry=base.loadoutLibrary?.[key];if(!entry)return [];if(!entry.portable&&!entry.replaceable)return [key];const configured=base.weaponReplacements?.[order-1]||[];return [...new Set([key,...configured])].filter(k=>base.loadoutLibrary[k]?.portable||base.loadoutLibrary[k]?.replaceable);}
export function replaceMainWeapon(base,token,index,key){const spec=loadoutSpec(base,token);if(!spec||!replacementKeys(base,spec.defaults.main[index],index,spec.defaults.mainOrders?.[index]).includes(key))throw Error('该槽位不能装备此武器');const keys=[...spec.keys];keys[index]=key;const value='slots:'+JSON.stringify([spec.legacy,keys]);if(!loadoutSpec(base,value))throw Error('不能重复装备同一武器');return value;}
export function equipmentName(base,token){const spec=loadoutSpec(base,token);return spec?spec.keys.map(k=>base.loadoutLibrary[k].weapon.name).join(' / '):'主武器配置';}
export function equipmentCost(base,token){const spec=loadoutSpec(base,token);if(!spec)return null;return [...spec.keys,...spec.defaults.secondary,...spec.defaults.actions].reduce((sum,k)=>sum+(base.loadoutLibrary[k]?.weapon.costIncrement||0),0);}
export function equippedModel(base,token){const spec=loadoutSpec(base,token);if(!spec)return null;
 const weapons=[...base.weapons],indices=new Map();for(const [key,entry]of Object.entries(base.loadoutLibrary)){if(!entry.weapon.tuning)continue;let slot=entry.slot;if(slot==null||weapons[slot]?.id!==entry.weapon.id){slot=weapons.length;weapons.push(entry.weapon);}indices.set(key,slot);}
 const melee=spec.keys.find(k=>base.loadoutLibrary[k].weapon.type==='melee');if(melee){weapons[0]=base.loadoutLibrary[melee].weapon;for(const k of spec.keys)if(k!==melee&&indices.get(k)===0){indices.set(k,weapons.length);weapons.push(base.loadoutLibrary[k].weapon);}indices.set(melee,0);}
 const main=spec.keys.map(k=>indices.get(k)),selected=new Set([...spec.keys,...spec.defaults.secondary,...spec.defaults.actions]);
 const layers=base.unit.layers.map(original=>{const owners=Object.entries(base.loadoutLibrary).filter(([,e])=>e.portable&&e.layers.includes(original.name)).map(([k])=>k);const layer={...original,visibleWhen:{...original.visibleWhen}};
 if(owners.length){const equipped=owners.filter(k=>selected.has(k));if(!equipped.length)layer.hidden=true;else {delete layer.visibleWhen.kit;if(layer.visibleWhen.heldWeapon){const ids=[...new Set(equipped.map(k=>base.loadoutLibrary[k].weapon.id))];layer.visibleWhen.heldWeapon=ids.length===1?ids[0]:ids;}}}
 else if(layer.visibleWhen.kit){const condition=layer.visibleWhen.kit;layer.hidden=layer.hidden||!(Array.isArray(condition)?condition.includes(spec.legacy):condition===spec.legacy);delete layer.visibleWhen.kit;}
 return layer;});
 const equipmentSlowdownPercent=[...selected].reduce((sum,k)=>sum+(base.loadoutLibrary[k]?.weapon.movementPenaltyPercent||0),0);
 return {...base,unit:{...base.unit,layers,equipmentSlowdownPercent,equipmentSpeedMultiplier:Math.max(0,1-equipmentSlowdownPercent/100)},weapons,skills:spec.defaults.secondary.filter(k=>base.loadoutLibrary[k].weapon.actionWeapon).map(k=>base.loadoutLibrary[k].weapon),kitMainSlots:{...base.kitMainSlots,[token]:main},kitSecondarySlots:{...base.kitSecondarySlots,[token]:spec.defaults.secondary.map(k=>indices.get(k))},kitSlots:{...base.kitSlots,[token]:main.find(s=>weapons[s].type!=='melee')??main[0]??0},equipmentSpec:spec};
}
