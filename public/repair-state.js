// Shared entry point for HQ and future repair/supply sources.
export function applyRepair(actor,unit,{hp=0,en=0},time){
 if(actor.hp<=0)return {hp:0,en:0};
 const healed=Math.max(0,Math.min(unit.stats.hp-actor.hp,hp));
 const supplied=Math.max(0,Math.min(unit.stats.en-actor.en,en));
 actor.hp+=healed;actor.en+=supplied;
 if(healed>0||supplied>0)actor.repairUntil=time+.25;
 return {hp:healed,en:supplied};
}
export const isRepairing=(actor,time)=>actor.hp>0&&(actor.repairUntil||0)>time;
