// Melee is a weapon property, never a reserved runtime slot.
export const isMeleeSlot=(data,slot)=>!!(data.weapons[slot]?.combos?.length||data.weapons[slot]?.actionWeapon)&&!data.weapons[slot]?.projectile?.tether;
export const meleeAction=(data,a)=>!!a.attack&&(a.attack.skill||isMeleeSlot(data,a.attack.slot));
export function primaryPoseActive(data,a,time){
 return !!a.counterStance||!!a.attack||!!a.charging||!!a.scoped||a.switchUntil>time||a.reload>0||time-(a.lastShot?.[a.slot]??-Infinity)<(data.weapons[a.slot]?.shotHold??2)+.12||time-(a.lastMeleeEnd??-Infinity)<.14;
}

export const activeMeleeCombo=(data,a)=>{const w=data.weapons[a.attack?.slot??a.slot];return a.attack?.clashFinish?w?.clashFinish:a.attack?.counter?w?.counter?.stage:w?.combos?.[a.attack?.comboIndex??0];};

// Opt-in restriction only applies when this equipment is used as a secondary.
export function secondaryFireBlocked(data,a,weapon){
 return !!weapon?.blockWhilePrimaryFiring&&!!((a.attack&&!a.attack.skill)||a.primaryRemaining||a.charging||a.artillery?.primary||a.input?.fire);
}
