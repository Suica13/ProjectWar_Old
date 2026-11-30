// Versioned migration: legacy positive reductions become negative modifiers once.
export function equipmentPenalties(w={}){const sign=w.mobilityModifierVersion===1?1:-1;return {boostSpeedPenalty:sign*(w.boostSpeedPenalty??(w.movementPenaltyPercent||0)*3),turnSpeedPenalty:sign*(w.turnSpeedPenalty??w.movementPenaltyPercent??0)};}
export function normalizeEquipmentPenalties(w){Object.assign(w,equipmentPenalties(w));w.mobilityModifierVersion=1;delete w.movementPenaltyPercent;return w;}
export function reducedTurnSpeed(unit,speed){return Math.max(0,speed+(unit.equipmentTurnSpeedPenalty||0));}
export const signedModifier=value=>Number(value)>0?'+'+value:String(value||0);
