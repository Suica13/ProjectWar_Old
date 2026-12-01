import {unitData} from './catalog.js';
export function applyStun(world,a,seconds){
 if(a.hp<=0)return;
 world.freezeMotion(a);a.stunUntil=Math.max(a.stunUntil||0,world.time+seconds);a.stun='stun';a.attack=null;a.reload=0;a.switchUntil=0;a.guarding=false;a.charging=false;a.secondaryClipUntil=0;a.meleeBuffered=false;
 world.clip(a,unitData(world.data,a).animations.Common_Stun?'Common_Stun':'Common_Daze');a.clipOnce=true;
 world.event('stun',{actor:a.id,unitId:a.unitId,x:a.x,y:a.y,effect:'Stun_1'});
}
export function applyWeaponStatus(world,target,owner,weapon,shield){
 if(target.hp<=0||shield)return;
 if(weapon.statusStun)applyStun(world,target,weapon.statusStun);
 if(weapon.statusBurn){target.burnUntil=Math.min(world.time+10,Math.max(world.time,target.burnUntil||0)+weapon.statusBurn);target.burnOwner=owner?.id;target.burnTick??=0;}
}
export function updateBurn(world,a,data,dt){
 if(world.localPilotId||a.hp<=0||!(a.burnUntil>world.time))return;
 a.burnTick=(a.burnTick||0)+dt;
 if(a.burnTick<.25)return;
 const span=a.burnTick;a.burnTick=0;
 world.damage(a,world.actors.get(a.burnOwner),{type:'status',damageComponents:{},nativePayload:{},trueDamage:data.unit.stats.hp*.015*span,silent:true},0);
}

export function recoverStun(world,a,data,clearDP=false){
 if(clearDP||a.stun==='down')a.dp=0;
 if(a.stun==='down'&&!clearDP)a.dpProtection=world.time+(data.unit.duel?.staggerRecoveryProtectionDuration??3);
 a.stun=null;a.stunUntil=0;a.disabledMotion=null;a.boosting=false;
}
