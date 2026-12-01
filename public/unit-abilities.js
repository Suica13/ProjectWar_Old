import {saveFormEquipment,restoreFormEquipment} from './transform-equipment.js';
import {applyStun} from './status-effects.js';
import {unitData,mainSlots,secondarySlots} from './catalog.js';
﻿// Real-time abilities are pilot-controlled; HP recovery/drain remain authoritative.
export const SYSTEM_HOLD=1,SYSTEM_DURATION=60;
export function systemAbility(unit,actor){return unit.abilities?.find(a=>a.id===actor?.systemId)||unit.abilities?.find(a=>!['passive','flight','transform','phase_shift','optical_camouflage'].includes(a.type));}
export function transformAbility(unit){return unit.abilities?.find(a=>a.type==='transform');}
export function flightAbility(unit){return unit.abilities?.find(a=>a.type==='flight');}
export function canStartSystem(actor,unit,time){
 const spec=systemAbility(unit);
 return !!spec&&actor.hp>unit.stats.hp*(spec.minHp||0)&&!actor.systemId&&!actor.stun&&!actor.entryActive&&!actor.artillery&&!actor.attack&&time>=(actor.systemReady||0)&&actor.en>=(spec.enCost||0);
}
export function recoverSystemHp(actor,unit,spec){if(spec?.heal)actor.hp=Math.min(unit.stats.hp,actor.hp+unit.stats.hp*spec.heal);}
// Expiry is tracked independently from client pose packets so an end packet cannot cancel it.
export function armSystemExpiry(a,spec,time){if(spec?.selfDestruct&&a.systemDetonateAt==null){a.systemDetonateAt=time+(spec.duration||SYSTEM_DURATION);a.systemDetonation=structuredClone(spec.selfDestruct);}}
export function expireSystem(world,a){
 if(world.localPilotId||a.systemDetonateAt==null||world.time<a.systemDetonateAt||a.hp<=0)return;
 const spec=a.systemDetonation;a.systemDetonateAt=null;a.systemId=null;a.systemCharge=0;
 a.spawnProtectedUntil=0;
 world.damage(a,null,{type:'status',trueDamage:a.hp+1,damageComponents:{},nativePayload:{},silent:true},0);
 world.event('hit',{actor:a.id,x:a.x,y:a.y,elevation:a.elevation,angle:0,effect:'Explosion_Hit_1',damage:0});
 const weapon={type:'shell',areaDamage:true,damageComponents:{shell:spec.shellDamage},nativePayload:{DpDamage:spec.dp}};
 for(const target of world.actors.values())if(target!==a&&target.team!==a.team&&world.hittable(target)&&Math.hypot(target.x-a.x,target.y-a.y)<=spec.radius)world.damage(target,a,weapon,Math.atan2(target.y-a.y,target.x-a.x));
}
export function updateAbilities(world,a,data,dt,input=true){
 const unit=data.unit,spec=a.systemId?systemAbility(unit,a):a.input.boostSystem?unit.abilities?.find(s=>['fullboost','overboost'].includes(s.type)):systemAbility(unit),flight=flightAbility(unit),time=world.time;
 expireSystem(world,a);
 if(a.hp<=0){a.systemDetonateAt=null;a.systemId=null;a.systemCharge=0;a.flying=false;a.flightPending=false;a.transformPending=false;return;}
 if(a.systemId){
  if(!world.localPilotId&&spec?.hpDrain){if(spec.type==='overboost')world.damage(a,null,{type:'status',damageComponents:{},nativePayload:{},trueDamage:unit.stats.hp*spec.hpDrain*dt,silent:true},0);else a.hp=Math.max(unit.stats.hp*(spec.stopHp||.1),a.hp-unit.stats.hp*spec.hpDrain*dt);}
  const lowHp=spec?.type==='overdrive'&&a.hp<=unit.stats.hp*.1;
  if(a.systemId&&(lowHp||time>=a.systemUntil)){
   a.systemId=null;a.systemCharge=0;a.systemForcedEndAt=time;
   if(spec?.type==='overdrive')applyStun(world,a,1);
   world.event('systemEnd',{actor:a.id,unitId:a.unitId,x:a.x,y:a.y});
  }
 }
 if(a.stun||a.entryActive){a.transformPending=false;a.systemCharge=0;a.flying=false;return;}
 if(!input)return;
 const i=a.input;
 if(unit.vehicleController?.type==='ship'){if(a.shipAimPending||i.system&&!a.shipAimHeld)a.shipAimMode=a.shipAimMode==='direction'?'point':'direction';a.shipAimPending=false;a.shipAimHeld=!!i.system;}
 if(a.transformPending){
  a.transformPending=false;const transform=transformAbility(unit);
  if(transform&&time>=(a.transformReady||0)&&!a.artillery&&!a.attack&&!a.reload){saveFormEquipment(a,data);a.transformed=!a.transformed;const next=unitData(world.data,a);restoreFormEquipment(a,next);if(a.transformed&&transform.deploymentMode)world.moveDisabled(a);a.transformReady=time+(transform.cooldown||.5);a.secondaryClipUntil=0;a.charging=false;a.chargeElapsed=0;a.chargeReleasePending=false;a.missileLockProgress=0;a.missileLockTarget=null;a.clip='Common_Idle';a.clipStart=time;a.primaryRemaining=a.secondaryRemaining=0;world.event('transformToggle',{actor:a.id,unitId:a.unitId,x:a.x,y:a.y,active:a.transformed});}
 }
 const holding=i.system||i.boostSystem;
 if(!holding){a.systemCharge=0;a.systemHeld=false;}
 else if(spec&&!a.systemHeld&&canStartSystem(a,{...unit,abilities:[spec]},time)){
  a.systemCharge=Math.min(SYSTEM_HOLD,(a.systemCharge||0)+dt);
  if(a.systemCharge>=SYSTEM_HOLD-1e-8){
   a.systemCharge=0;a.systemHeld=true;a.systemId=spec.id;a.systemStartedAt=time;a.systemUntil=time+(spec.duration||SYSTEM_DURATION);armSystemExpiry(a,spec,time);a.systemReady=a.systemUntil+(spec.cooldown||30);
   a.en-=spec.enCost||0;if(["fullboost","overboost"].includes(spec.type)){a.heat=0;a.overheated=false;}if(!world.localPilotId)recoverSystemHp(a,unit,spec);
   a.charging=false;a.chargeElapsed=0;a.guarding=false;
   world.event('systemStart',{actor:a.id,unitId:a.unitId,x:a.x,y:a.y,ability:spec.id});
  }
 }else a.systemCharge=0;
 if((a.flightPending||i.flight&&!a.flightHeld)&&flight&&!a.artillery&&time>=(a.flightReady||0)){
  if(a.flying||!a.overheated){a.flying=!a.flying;a.flightReady=time+(flight.cooldown||.5);world.event('flightToggle',{actor:a.id,unitId:a.unitId,x:a.x,y:a.y,active:a.flying});}
 }
 a.flightPending=false;a.flightHeld=!!i.flight;
 if(a.flying&&unit.vehicleController?.type!=='aircraft'){
  a.heat=Math.min(unit.boostCapacity,a.heat+(flight?.heatPerSecond||12)*dt);
  if(a.heat>=unit.boostCapacity||a.overheated){a.flying=false;a.overheated=true;}
 }
}
export function systemSpeed(unit,a){return a.systemId?(systemAbility(unit,a)?.speedMultiplier||1):1;}
export function systemAttackBonus(unit,a,kind){return a?.systemId?(systemAbility(unit,a)?.attackBonus?.[kind]||0):0;}
