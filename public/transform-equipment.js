export const FORM_WEAPON_FIELDS=['ammo','spareMagazines','weaponHeat','weaponHeatLocked','weaponCooling','weaponOverheated','weaponReady','lastShot','firePoseStart','shotBarrels'];
export const FORM_TIME_FIELDS=['weaponReady','lastShot','firePoseStart'];
// Display names can collide (AP/HE both named cannon); shared weapon IDs are stable across forms.
const identity=w=>w?.stateIdentity||w?.id||w?.name;
export function saveFormEquipment(a,model){
 a.formSelections??={};a.formSelections[a.transformed?'transformed':'normal']={main:identity(model.weapons[a.slot]),secondary:identity(model.weapons[a.secondarySlot])};
 a.sharedWeaponState??={};
 const slots=new Set([...(model.kitMainSlots?.[a.kit]||[]),...(model.kitSecondarySlots?.[a.kit]||[]),a.slot,a.secondarySlot]);
 for(const slot of slots){const w=model.weapons[slot];if(!w||w.disabled)continue;const state={};for(const field of FORM_WEAPON_FIELDS)if(a[field]?.[slot]!==undefined)state[field]=structuredClone(a[field][slot]);a.sharedWeaponState[identity(w)]=state;}
}
export function restoreFormEquipment(a,model){
 for(const [slot,w]of model.weapons.entries()){
  const state=a.sharedWeaponState?.[identity(w)];if(!state)continue;
  for(const field of FORM_WEAPON_FIELDS)if(state[field]!==undefined){a[field]??=[];a[field][slot]=structuredClone(state[field]);}
 }
 const selected=a.formSelections?.[a.transformed?'transformed':'normal'];
 const main=(model.kitMainSlots?.[a.kit]||[]).filter(s=>!model.weapons[s]?.placeholder&&!model.weapons[s]?.disabled),subs=(model.kitSecondarySlots?.[a.kit]||[]).filter(s=>!model.weapons[s]?.placeholder&&!model.weapons[s]?.disabled);
 a.slot=a.input.slot=main.find(s=>identity(model.weapons[s])===selected?.main)??model.kitSlots[a.kit]??main[0]??0;
 a.primarySlot=a.slot;a.secondarySlot=subs.find(s=>identity(model.weapons[s])===selected?.secondary)??subs[0]??2;
}
