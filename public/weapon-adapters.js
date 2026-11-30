// Weapon balance is shared; only model attachment and animation data lives here.
export function unitWeaponEntry(armory,key,unit){
 const entry=armory.weapons[key],adapter=armory.profiles[unit]?.weaponAdapters?.[key];
 return entry&&adapter?{...entry,presentation:adapter.presentation?{...adapter.presentation,animations:{...entry.presentation.animations,...adapter.presentation.animations}}:entry.presentation,weapon:{...entry.weapon,...adapter.weapon}}:entry;
}
