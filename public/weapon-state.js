// Melee is a weapon property, never a reserved runtime slot.
export const isMeleeSlot=(data,slot)=>!!data.weapons[slot]?.combos?.length&&!data.weapons[slot]?.projectile?.tether;
export const meleeAction=(data,a)=>!!a.attack&&(a.attack.skill||isMeleeSlot(data,a.attack.slot));
export function primaryPoseActive(data,a,time){
 return !!a.attack||!!a.charging||!!a.scoped||a.switchUntil>time||a.reload>0||time-(a.lastShot?.[a.slot]??-Infinity)<(data.weapons[a.slot]?.shotHold??2)+.12||time-(a.lastMeleeEnd??-Infinity)<.14;
}
