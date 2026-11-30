const sections=new Set(['weapons','shields']);
export function createEquipmentVariant(armory,section,sourceId,id,name){
 if(!sections.has(section)||!armory[section]?.[sourceId])throw Error('找不到原装备');
 if(!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,95}$/.test(id)||id==='__proto__'||Object.hasOwn(armory[section],id))throw Error('变体 ID 无效或已存在');
 const value=structuredClone(armory[section][sourceId]);value.id=id;value.name=name?.trim()||value.name+' · 变体';value.variantOf=sourceId;
 if(section==='weapons'){value.weapon.id=id;value.weapon.name=value.name;if(value.weapon.localization?.zh)value.weapon.localization.zh.name=value.name;}
 return value;
}
const contains=(value,id)=>value===id||!!value&&typeof value==='object'&&Object.values(value).some(v=>contains(v,id));
export function assertVariantDeletion(armory,section,id){
 if(!sections.has(section)||!armory[section]?.[id]?.variantOf)throw Error('仅可删除创建的变体');
 const reference=(section==='shields'?'shield:':'weapon:')+id;if([...Object.values(armory.weapons).map(e=>e.weapon),...Object.values(armory.shields||{})].some(e=>e.boundEquipment?.includes(reference)))throw Error('该装备仍被其他装备绑定');
 const units=Object.entries(armory.units).filter(([,v])=>contains(v,id)).map(([key])=>key);
 if(section==='weapons'&&Object.values(armory.shields||{}).some(s=>s.weapons?.includes(id)))throw Error('该武器仍属于盾牌自带武装');
 const children=Object.entries(armory[section]).filter(([key,v])=>key!==id&&v.variantOf===id).map(([key])=>key);
 if(units.length||children.length)throw Error('该变体仍被引用，请先移除配置：'+[...units,...children].join('、'));
}
