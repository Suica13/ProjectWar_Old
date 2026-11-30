import {isMeleeSlot} from './weapon-state.js';
import {recoverSystemHp,systemAbility} from "./unit-abilities.js";
import { unitData } from "./catalog.js";

// These fields belong to the pilot. Damage, deployment and match state do not.
export const PILOT_FIELDS = (`x y angle vx vy moveVX moveVY moveAngle moving walkStart walkSpeed restPoseUntil
systemId systemStartedAt systemUntil systemReady systemCharge systemHeld flying flightHeld flightReady boosting boostHeld boostAge boostCooldown heat overheated elevation verticalSpeed guarding
artillery artilleryNonce secondaryClip secondaryClipStart secondaryClipUntil secondarySlot transformed transformReady slot switchSlot switchStart switchUntil clip clipStart clipOnce animationEnd locomotion locomotionStart
scoped secondaryReload secondaryReloadSlot secondaryReloadStart lastMeleeSlot attack comboIndex meleeTransition lastMeleeEnd lastMeleeCombo lastAttackSkill
shotBarrels ammo en spareMagazines weaponHeat weaponHeatLocked weaponCooling weaponOverheated weaponReady lastShot firePoseStart
cooldown reload reloadSlot reloadStart secondaryReady secondaryRemaining secondaryNext secondaryBarrel
primaryRemaining primaryNext primaryBurstSlot primaryGuidanceTarget primaryBarrel
secondaryLockTarget secondaryLockProgress secondaryLockSlot secondaryCharging secondaryChargeElapsed secondaryChargeSlot secondaryChargeFullAt secondaryChargeMultiplier lock missileLockTarget missileLockProgress charging chargeElapsed chargeFullAt lastEnergyUse skillReady`).split(/\s+/);
const TIMES = new Set(`restPoseUntil secondaryReloadStart secondaryClipStart secondaryClipUntil systemStartedAt systemUntil systemReady flightReady transformReady walkStart switchStart switchUntil clipStart animationEnd locomotionStart lastMeleeEnd reloadStart secondaryReady secondaryNext primaryNext secondaryChargeFullAt chargeFullAt lastEnergyUse skillReady`.split(' '));
export const PILOT_EVENTS = new Set(['transformToggle','systemStart','systemEnd','flightToggle','fire','boostStart','landing','dryFire','reloadStart','reloadEnd','switchMelee','switchRanged','chargeStart','chargeReady','missileLockReady']);
export function pilotState(actor, offset=0) {
 const out={};
 for(const key of PILOT_FIELDS) if(actor[key]!==undefined) out[key]=structuredClone(actor[key]);
 for(const key of TIMES) if(Number.isFinite(out[key])&&out[key]>0)out[key]+=offset;
 for(const key of ['weaponReady','lastShot','firePoseStart'])if(out[key])out[key]=out[key].map(t=>t>0?t+offset:t);
 if(out.artillery){out.artillery.startedAt+=offset;out.artillery.next+=offset;out.artillery.until+=offset;}
 if(out.attack)for(const key of ['hitAt','endAt'])out.attack[key]+=offset;
 if(out.meleeTransition)out.meleeTransition.start+=offset;
 return out;
}
export function receivePilot(world,id,packet) {
 const a=world.actors.get(id);
 if(!a||a.bot||a.hp<=0||a.stun||a.awaitingSortie||a.entryActive||world.match.ended||world.match.phase&&world.match.phase!=='active')return false;
 if(!packet||!Number.isFinite(packet.time)||!Number.isSafeInteger(packet.seq)||packet.seq<=(a.pilotSeq??-1)||packet.deployedAt!==a.deployedAt)return false;
 const control=packet.state;
 if(!control||!['x','y','angle'].every(k=>Number.isFinite(control[k])))return false;
 const shifted=pilotState(control,world.time-packet.time);
 const key=control.attack?`${packet.deployedAt}:${control.clipStart}:${control.attack.slot}:${control.attack.comboIndex}:${!!control.attack.skill}`:null;
 if(shifted.attack){
  // A new pose packet must not make the same swing damage a target twice.
  shifted.attack.hitIds=key===a.pilotAttackKey?(a.attack?.hitIds||[]):[];
  shifted.attack.hitBuildings=key===a.pilotAttackKey?(a.attack?.hitBuildings||[]):[];
 }
 Object.assign(a,shifted);a.pilotAttackKey=key;a.pilotSeq=packet.seq;a.clientControlled=true;
 const model=unitData(world.data,a);
 for(const p of packet.shots||[]){
  if(!model.weapons[p.slot]||isMeleeSlot(model,p.slot)||![p.x,p.y,p.angle,p.speed,p.life].every(Number.isFinite))continue;
  world.projectiles.push({...p,id:++world.serial,owner:id,unitId:a.unitId,t:world.time});
  a.spawnProtectedUntil=0;
 }
 for(const e of packet.events||[]){
  if(!PILOT_EVENTS.has(e.type))continue;
  world.event(e.type,{...e,id:++world.serial,t:world.time,actor:id,unitId:a.unitId});
  if(e.type==='fire')a.spawnProtectedUntil=0;
  if(e.type==='systemStart')recoverSystemHp(a,model.unit,model.unit.abilities?.find(s=>s.id===e.ability));
 }
 for(const contact of packet.contacts||[]){
  const target=world.actors.get(contact.id);
  if(target&&world.enemy(a,target))world.damage(target,a,model.skills[0],contact.angle);
 }
 return true;
}
