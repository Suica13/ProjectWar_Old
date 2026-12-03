import {loadoutSpec,equippedModel,equipmentCost} from './weapon-loadout.js';
const cache = new WeakMap();
const actorModels=new WeakMap();
export const UNIT_IDS = [
  "RGM_79",
  "ACV",
  "AgamemnonClass",
  "Agile",
  "AMF_101",
  "AMF_101C",
  "AMS_Squad",
  "AntiZakuTank",
  "Apsaras",
  "ApsarasII",
  "ApsarasIII",
  "ArchangelClass",
  "Army_Squad_EFSF_0079_N_G_A",
  "Army_Squad_OMNI_CE71_N_G_A",
  "Army_Squad_ZAFT_CE71_N_G_A",
  "Army_Squad_ZEON_0079_N_G_A",
  "BigTrayClass",
  "BlancRival",
  "BurkeClass",
  "ChivvayClass",
  "ColumbusClass",
  "ConnectedArmoredVehicle",
  "Cui",
  "DabudeClass",
  "Dash",
  "DEPP_ROG",
  "Dodai2",
  "DodaiYS",
  "DonEscargot",
  "Dopp",
  "DrakeClass",
  "EF_Heli",
  "EF_MinigunAPC",
  "EF_TorpedoBoat",
  "EMS_05M",
  "EMS_10",
  "EMS_10_1",
  "FalmerClass",
  "FanFan",
  "FatUncle",
  "FatUncleKai",
  "FFB_7Bst",
  "FF_4",
  "FF_6",
  "FF_B2",
  "FF_S3",
  "FF_X7",
  "FF_X7Bst",
  "FF_X7Bst_II",
  "FX_550",
  "F_7D",
  "GallopClass",
  "Gattle",
  "GAT_01",
  "GAT_01D",
  "GAT_01D1",
  "GAT_01D1_AS",
  "GAT_01D_AS",
  "GAT_X102",
  "GAT_X102_AS",
  "GAT_X103",
  "GAT_X105",
  "GAT_X105_A",
  "GAT_X105_L",
  "GAT_X105_S",
  "GAT_X207",
  "GAT_X303",
  "GawClass",
  "Gunperry",
  "Guul",
  "GwazineClass",
  "G_Bull_Easy",
  "G_Fighter",
  "HeavyForkClass",
  "HimalayaClass",
  "Infestus",
  "JiccoClass",
  "JotunheimClass",
  "LaurasiaClass",
  "LinearArtillery",
  "LinearGunTank",
  "Luggun",
  "MagellanClass",
  "MagellanClass_Green",
  "MarseilleIIIClass",
  "MAX_03",
  "MA_04X",
  "Medea",
  "MedeaKai",
  "MiniTrayClass",
  "MissileCar",
  "MissileCar_CE",
  "MP_02A",
  "MSM_03",
  "MSM_04",
  "MS_05",
  "MS_05S",
  "MS_05SP",
  "MS_06C",
  "MS_06D",
  "MS_06E",
  "MS_06E3",
  "MS_06F2",
  "MS_06F2_Commander",
  "MS_06F_EFSF",
  "MS_06F_MineLayer",
  "MS_06G",
  "MS_06J",
  "MS_06JK",
  "MS_06K",
  "MS_06M",
  "MS_06RD_4",
  "MS_06R_1",
  "MS_06R_1A",
  "MS_06R_3S",
  "MS_06S",
  "MS_06S_CharCustom",
  "MS_06S_DozleCustom",
  "MS_06T",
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
  "MS_09R_CharCustom",
  "MS_10",
  "MS_11",
  "MS_11S",
  "MS_12",
  "MTank",
  "MTank_Eins",
  "MusaiClass",
  "M_Type_Submarine",
  "M_Type_Submarine_ZEON",
  "NazcaClass",
  "NelsonClass",
  "OMNI_MinigunAPC",
  "PapuaClass",
  "PatrolAircraft",
  "PegasusClass",
  "PowerCar",
  "RB_79",
  "RB_79K",
  "RB_79M",
  "RB_79N",
  "RFF_06",
  "RGM_79DO",
  "RGM_79F",
  "RGM_79L",
  "RGM_79T",
  "RGM_79U",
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
  "RX_78_2_ACE",
  "RX_78_4",
  "RX_78_5",
  "RX_79_BD_1",
  "RX_79_BD_2",
  "RX_79_BD_2_NMBS",
  "RX_79_BD_3",
  "RX_79_G",
  "RX_79_G_Ez8",
  "RX_79_G_Ez8_WithBackpack",
  "RX_79_G_WithBackpack",
  "RX_80PR",
  "RX_80PR_GroundType",
  "SalamisClass",
  "SamsonGroundTransportTruck",
  "SFU_X79",
  "SupplyTruck",
  "TFA_2",
  "Thoroughbred",
  "TMF_A_802",
  "TS_MA2",
  "TS_MA2_H",
  "Type61",
  "Type61A5",
  "Type61_SPG",
  "Type74",
  "Type74Kai",
  "UMF_4A",
  "UMF_5",
  "UWMF_S_1",
  "U_Type_Submarine",
  "U_Type_Submarine_ZEON",
  "VoLPHAU",
  "VTOLFighter",
  "VTOLTransport",
  "Wappa",
  "WhiteBase",
  "YMS_09",
  "YMT_05",
  "ZanzibarClass",
  "ZGMF_1017",
  "ZGMF_1017M",
  "ZGMF_1017_D",
  "ZGMF_1017_H",
  "ZGMF_515",
  "ZGMF_600",
  "ZGMF_LRR704B",
  "ZGMT_01",
  "ZN_APC",
  "ZN_APC_WithMS",
  "ZN_Heli",
  "MS_06F",
  "RGM_79_G",
  "MS_09",
  "RX_78_1",
  "MS_14A",
  "RX_77_2"
];
export function clearUnitCache(root){cache.delete(root);actorModels.delete(root);}
export function unitData(root,actor){
 if(!actor||typeof actor!=='object')return resolveUnitData(root,actor);
 let models=actorModels.get(root);if(!models){models=new WeakMap();actorModels.set(root,models);}
 const hit=models.get(actor),source=root.roster?.[actor.unitId]||root;
 if(hit&&hit.id===actor.unitId&&hit.kit===actor.kit&&hit.transformed===!!actor.transformed&&hit.source===source)return hit.model;
 const model=resolveUnitData(root,actor);models.set(actor,{id:actor.unitId,kit:actor.kit,transformed:!!actor.transformed,source,model});return model;
}
function resolveUnitData(root, actor) {
  const id=typeof actor==="string"?actor:actor?.unitId;
  let base=root;
  if(id&&id!==root.unit.id&&root.roster?.[id]){
    if(!cache.has(root))cache.set(root,new Map());const map=cache.get(root);
    if(!map.has(id))map.set(id,{...root,...root.roster[id]});base=map.get(id);
  }
  const kit=typeof actor==="object"?actor?.kit:null;
  if(kit&&base.weaponLoadouts){if(!cache.has(base))cache.set(base,new Map());const variants=cache.get(base),key='equipment:'+kit;if(!variants.has(key)){const model=equippedModel(base,kit);if(model)variants.set(key,model);}if(variants.has(key))return transformedData(variants.get(key),actor);}
  if(!kit||!base.kitMelee?.[kit]&&!base.kitActions?.[kit])return transformedData(base,actor);
  if(!cache.has(base))cache.set(base,new Map());const map=cache.get(base),key=`kit:${kit}`;
  if(!map.has(key))map.set(key,{...base,weapons:[base.kitMelee?.[kit]||base.weapons[0],...base.weapons.slice(1)],skills:base.kitActions?.[kit]??base.skills});
  return transformedData(map.get(key),actor);
}
export function loadoutCost(root,actor,kit){
  const model=unitData(root,actor),chosen=kit??actor?.kit??model.unit.defaultWeaponKit??model.unit.weaponKits[0]?.id;
  return model.unit.stats.cost+(equipmentCost(model,chosen)??(model.unit.weaponKits.find(k=>k.id===chosen)?.cost||0));
}
export function respawnSeconds(root,actor,kit){return loadoutCost(root,actor,kit)*2/10;}
export function costLabel(root,actor,kit){return `${loadoutCost(root,actor,kit)}C ${respawnSeconds(root,actor,kit)}S`;}
export function kitSlot(data, kit) {
  return data.kitSlots?.[kit] ?? 1;
}
export function normalizeLoadout(root, value = {}) {
  const id = UNIT_IDS.includes(value.unit) ? value.unit : UNIT_IDS[0];
  const data = unitData(root, id);
  const kit = (loadoutSpec(data,value.kit)||Object.hasOwn(data.kitSlots, value.kit))
    ? value.kit
    : (data.unit.defaultWeaponKit||data.unit.weaponKits[0].id);
  return { unit: id, kit, main: 1, secondary: secondarySlots(unitData(root,{unitId:id,kit}),kit).length>0 };
}

export function normalizeInventory(value) {
  return Object.fromEntries(UNIT_IDS.map(id=>[id,value && Object.hasOwn(value,id) ? Math.max(0,Math.min(20,Math.floor(Number(value[id])||0))) : 1]));
}
export function inventoryUnits(profile) {
  const inventory=normalizeInventory(profile.inventory);
  return UNIT_IDS.flatMap(id=>Array.from({length:inventory[id]},()=>id));
}
export function normalizeFormation(value, selected = "RGM_79", inventory = null) {
  if(Array.isArray(value)&&value.some(id=>id===null)){
    const stock=normalizeInventory(inventory),used={};
    return Array.from({length:4},(_,i)=>{const id=value[i];if(!UNIT_IDS.includes(id)||(used[id]||0)>=stock[id])return null;used[id]=(used[id]||0)+1;return id;});
  }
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
  return normalizeFormation(profile.formation, profile.unit, normalizeInventory(profile.inventory)).map((unit,index) => unit===null ? {unit:null,kit:null} : normalizeLoadout(root, {
    unit, kit: profile.formationKits?.[index] || (unit === profile.unit ? profile.kit : profile.loadouts?.[unit]),
  }));
}

export function mainSlots(data,kit){return (data.kitMainSlots?.[kit] || [0,kitSlot(data,kit)]).filter(s=>!data.weapons[s]?.placeholder&&!data.weapons[s]?.shieldLocked);}

export function weaponSlotNumber(data,kit,slot,secondary=false){const slots=(secondary?data.kitSecondarySlots?.[kit]:data.kitMainSlots?.[kit])||(secondary?secondarySlots(data,kit):mainSlots(data,kit)),index=slots.indexOf(slot),spec=data.equipmentSpec?.defaults||data.weaponLoadouts?.[kit];return spec?.[secondary?'secondaryOrders':'mainOrders']?.[index]??index+1;}

export function orderedInventory(root,profile){
 const ids=inventoryUnits(profile),sort=profile.unitSort||"stock";
 const kit=id=>id===profile.unit?profile.kit:profile.loadouts?.[id];
 return ids.sort((a,b)=>Number(!!unitData(root,a).unit.wip)-Number(!!unitData(root,b).unit.wip)||(sort==="cost-up"?loadoutCost(root,a,kit(a))-loadoutCost(root,b,kit(b)):sort==="cost-down"?loadoutCost(root,b,kit(b))-loadoutCost(root,a,kit(a)):sort==="name"?unitData(root,a).unit.name.localeCompare(unitData(root,b).unit.name,"zh-CN"):0));
}
export function inventoryNumber(root,profile,id,occurrence=0){const list=orderedInventory(root,profile);return list.findIndex((unit,i)=>unit===id&&list.slice(0,i).filter(x=>x===id).length===occurrence)+1;}

export const hasFiniteMagazine=weapon=>weapon.energyMode==='magazine'&&!weapon.infiniteAmmo&&(weapon.tuning?.magazine??1)>0;
export function weaponNeedsReload(actor,weapon,slot){
 return hasFiniteMagazine(weapon)&&(actor.ammo?.[slot]??0)<=0&&weapon.tuning?.reload>0&&actor.en>=(weapon.reloadEnergy||0)&&!(actor.reload>0&&actor.reloadSlot===slot)&&!(actor.secondaryReload>0&&actor.secondaryReloadSlot===slot);
}
export function weaponEnergyBlocked(actor,weapon,slot){
  if(weapon.actionWeapon&&actor.overheated)return true;
  if(hasFiniteMagazine(weapon))return (actor.ammo?.[slot]??0)<=0 && !(actor.reload>0&&actor.reloadSlot===slot) && !(actor.secondaryReload>0&&actor.secondaryReloadSlot===slot) && actor.en<(weapon.reloadEnergy||0);
  return actor.en<(weapon.energyCost||0);
}

export function secondarySlots(data,kit){return (data.kitSecondarySlots?.[kit]??(data.weapons[2]?.disabled?[]:[2])).filter(s=>!data.weapons[s]?.placeholder&&!data.weapons[s]?.shieldLocked);}

function transformedData(base,actor){
 if(!actor?.transformed)return base;
 const ability=base.unit.abilities?.find(s=>s.type==='transform');if(!ability?.form)return base;
 if(!cache.has(base))cache.set(base,new Map());const map=cache.get(base);const cacheKey='transformed:'+actor.kit;if(map.has(cacheKey))return map.get(cacheKey);
 const configured=base.transformLoadouts?.[base.equipmentSpec?.legacy||actor.kit];
 if(configured)base=equippedModel(base.equipmentBase||base,actor.kit,true)||base;
 const form=ability.form,mobility={...base.unit.mobility};
 for(const key of ['moveSpeed','walkSpeed'])if(mobility[key]!=null)mobility[key]*=form.speedMultiplier;
 for(const key of ['boostSpeed','boostStartForceSpeed'])if(mobility[key]!=null)mobility[key]*=form.boostMultiplier;
 for(const key of ['moveRotateSpeed','boostRotateSpeed'])if(mobility[key]!=null)mobility[key]*=form.turnMultiplier;
 const formKit=form.kitMap?.[base.equipmentSpec?.legacy||actor.kit]||form.defaultKit;
 const allowed=form.kitWeapons?.[formKit]||form.weaponIds;
 const weapons=base.weapons.map(w=>(configured||allowed.includes(w.id)&&(!form.weaponOverrides||form.weaponOverrides[w.id]))?{...w,...form.weaponOverrides?.[w.id],disabled:!!w.shieldLocked}:{...w,disabled:true});
 const primary=configured?base.kitMainSlots:Object.fromEntries(Object.entries(base.kitMainSlots||{}).map(([kit,slots])=>[kit,slots.filter(s=>!weapons[s].disabled)]));
 for(const kit of Object.keys(primary))if(!primary[kit].length)primary[kit]=[0];
 const secondary=configured?base.kitSecondarySlots:Object.fromEntries(Object.keys(base.kitSlots).map(kit=>[kit,weapons.flatMap((w,s)=>s>0&&!w.disabled&&!primary[kit].includes(s)?[s]:[])]));
 const result={...base,unit:{...base.unit,mobility,skeleton:form.skeleton,layers:[...form.layers.filter(l=>!l.visibleWhen?.shieldVisible),...base.unit.layers.filter(l=>l.visibleWhen?.shieldVisible)],materials:{...base.unit.materials,textures:{...base.unit.materials.textures,...form.textures}}},animations:{...base.animations,...form.animations},weapons,
 kitMainSlots:primary,kitSecondarySlots:secondary,kitSlots:Object.fromEntries(Object.keys(primary).map(kit=>[kit,primary[kit].find(s=>s>0)??0]))};
 map.set(cacheKey,result);return result;
}
