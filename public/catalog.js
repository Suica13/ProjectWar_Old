const cache = new WeakMap();
export const UNIT_IDS = [
  "RGM_79",
  "EMS_10",
  "EMS_10_1",
  "MSM_03",
  "MSM_04",
  "MS_05",
  "MS_05SP",
  "MS_06C",
  "MS_06D",
  "MS_06E",
  "MS_06F2",
  "MS_06F2_Commander",
  "MS_06F_MineLayer",
  "MS_06G",
  "MS_06J",
  "MS_06JK",
  "MS_06K",
  "MS_06M",
  "MS_06R_1",
  "MS_06R_1A",
  "MS_06S",
  "MS_06V",
  "MS_07A",
  "MS_07B",
  "MS_07B3",
  "MS_07H",
  "MS_07H8",
  "MS_08TX",
  "MS_08TX_Kai",
  "MS_09D",
  "MS_09R",
  "MS_10",
  "MS_11",
  "MS_11S",
  "MS_12",
  "RFF_06",
  "RGM_79DO",
  "RGM_79L",
  "RGM_79_Commander",
  "RGM_79_E",
  "RGM_79_G_SP",
  "RGM_79_G_SPACE",
  "RGM_79_G_WithBackpack",
  "RMV_1",
  "RTX_440",
  "RX_75",
  "RX_75R",
  "RX_77_3",
  "RX_77_3D",
  "RX_78XX",
  "RX_78_2",
  "RX_79_BD_1",
  "RX_79_BD_2",
  "RX_79_G",
  "RX_79_G_WithBackpack",
  "RX_80PR",
  "RX_80PR_GroundType",
  "YMT_05",
  "MS_06F",
  "RGM_79_G",
  "MS_09",
  "RX_78_1",
  "MS_14A",
  "RX_77_2"
];
export function unitData(root, actor) {
  const id=typeof actor==="string"?actor:actor?.unitId;
  let base=root;
  if(id&&id!==root.unit.id&&root.roster?.[id]){
    if(!cache.has(root))cache.set(root,new Map());const map=cache.get(root);
    if(!map.has(id))map.set(id,{...root,...root.roster[id]});base=map.get(id);
  }
  const kit=typeof actor==="object"?actor?.kit:null;
  if(!kit||!base.kitMelee?.[kit])return base;
  if(!cache.has(base))cache.set(base,new Map());const map=cache.get(base),key=`kit:${kit}`;
  if(!map.has(key))map.set(key,{...base,weapons:[base.kitMelee[kit],...base.weapons.slice(1)]});
  return map.get(key);
}
export function loadoutCost(root,actor,kit){
  const model=unitData(root,actor),chosen=kit??actor?.kit??model.unit.weaponKits[0]?.id;
  return model.unit.stats.cost+(model.unit.weaponKits.find(k=>k.id===chosen)?.cost||0);
}
export function respawnSeconds(root,actor,kit){return loadoutCost(root,actor,kit)/10;}
export function costLabel(root,actor,kit){return `${loadoutCost(root,actor,kit)}C ${respawnSeconds(root,actor,kit)}S`;}
export function kitSlot(data, kit) {
  return data.kitSlots?.[kit] ?? 1;
}
export function normalizeLoadout(root, value = {}) {
  const id = UNIT_IDS.includes(value.unit) ? value.unit : "RGM_79";
  const data = unitData(root, id);
  const kit = Object.hasOwn(data.kitSlots, value.kit)
    ? value.kit
    : data.unit.weaponKits[0].id;
  return { unit: id, kit, main: 1, secondary: !data.weapons[2].disabled };
}

export function normalizeInventory(value) {
  return Object.fromEntries(UNIT_IDS.map(id=>[id,value && Object.hasOwn(value,id) ? Math.max(0,Math.min(20,Math.floor(Number(value[id])||0))) : 1]));
}
export function inventoryUnits(profile) {
  const inventory=normalizeInventory(profile.inventory);
  return UNIT_IDS.flatMap(id=>Array.from({length:inventory[id]},()=>id));
}
export function normalizeFormation(value, selected = "RGM_79", inventory = null) {
  const ids = Array.isArray(value) ? value : [selected, ...UNIT_IDS];
  if(inventory){
    const stock=normalizeInventory(inventory),result=[];
    for(const id of [...ids,...UNIT_IDS.flatMap(id=>Array.from({length:stock[id]},()=>id))]){
      if(result.length===4)break;
      if((stock[id]||0)>result.filter(other=>other===id).length)result.push(id);
    }
    return result;
  }
  const result = ids.filter(id => UNIT_IDS.includes(id)).slice(0,4);
  for (const id of UNIT_IDS) { if(result.length===4) break; if(!result.includes(id)) result.push(id); }
  return result;
}
export function formationLoadouts(root, profile) {
  return normalizeFormation(profile.formation, profile.unit, normalizeInventory(profile.inventory)).map((unit,index) => normalizeLoadout(root, {
    unit, kit: profile.formationKits?.[index] || (unit === profile.unit ? profile.kit : profile.loadouts?.[unit]),
  }));
}

export function mainSlots(data,kit){return data.kitMainSlots?.[kit] || [0,kitSlot(data,kit)];}

export function orderedInventory(root,profile){
 const ids=inventoryUnits(profile),sort=profile.unitSort||"stock";
 const kit=id=>id===profile.unit?profile.kit:profile.loadouts?.[id];
 return ids.sort((a,b)=>sort==="cost-up"?loadoutCost(root,a,kit(a))-loadoutCost(root,b,kit(b)):sort==="cost-down"?loadoutCost(root,b,kit(b))-loadoutCost(root,a,kit(a)):sort==="name"?unitData(root,a).unit.name.localeCompare(unitData(root,b).unit.name,"zh-CN"):0);
}
export function inventoryNumber(root,profile,id,occurrence=0){const list=orderedInventory(root,profile);return list.findIndex((unit,i)=>unit===id&&list.slice(0,i).filter(x=>x===id).length===occurrence)+1;}

export function weaponEnergyBlocked(actor,weapon,slot){
  if(weapon.energyMode==="magazine")return (actor.ammo?.[slot]??0)<=0 && !(actor.reload>0&&actor.reloadSlot===slot) && actor.en<(weapon.reloadEnergy||0);
  return actor.en<(weapon.energyCost||0);
}
