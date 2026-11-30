// Compatibility for old editor data; current definitions store fixed reductions.
export function equipmentPenalties(w={}){return {boostSpeedPenalty:w.boostSpeedPenalty??(w.movementPenaltyPercent||0)*3,turnSpeedPenalty:w.turnSpeedPenalty??w.movementPenaltyPercent??0};}
export function normalizeEquipmentPenalties(w){Object.assign(w,equipmentPenalties(w));delete w.movementPenaltyPercent;return w;}
export function reducedTurnSpeed(unit,speed){return Math.max(0,speed-(unit.equipmentTurnSpeedPenalty||0));}
