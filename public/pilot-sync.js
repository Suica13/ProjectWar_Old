import {startEvasion} from './combat-skills.js';
import {FORM_TIME_FIELDS} from './transform-equipment.js';
import {isMeleeSlot} from './weapon-state.js';
import {recoverSystemHp,systemAbility,armSystemExpiry} from "./unit-abilities.js";
import { unitData } from "./catalog.js";

// These fields belong to the pilot. Damage, deployment and match state do not.
export const PILOT_FIELDS = (`evasionSerial evasionStartedAt evasionUntil evasionAngle lastBoostTap hqActiveInput hqEnergySeen psRequested psToggleReady opticalCloaked opticalReady opticalHeld cloakStartedAt psEnergySeen shipAimMode shipAimPoint shipAimHeld turretTargets vehicleAim turretAngles vehicleSweep x y angle vx vy moveVX moveVY moveAngle moving walkStart walkSpeed idleSuppressedUntil restPoseUntil
systemId systemStartedAt systemUntil systemReady systemCharge systemHeld flying flightHeld flightReady boosting boostHeld boostAge boostCooldown heat overheated elevation verticalSpeed guarding
artillery artilleryNonce secondaryClip secondaryClipStart secondaryClipUntil secondarySlot transformed transformReady slot switchSlot switchStart switchUntil clip clipStart clipOnce animationEnd locomotion locomotionStart
formSelections sharedWeaponState scoped secondaryReload secondaryReloadSlot secondaryReloadStart lastMeleeSlot attack comboIndex meleeTransition lastMeleeEnd lastMeleeCombo lastMeleeCounter counterStance lastAttackSkill
shotBarrels ammo en spareMagazines weaponHeat weaponHeatLocked weaponCooling weaponOverheated weaponReady lastShot firePoseStart
cooldown reload reloadSlot reloadStart secondaryReady secondaryRemaining secondaryNext secondaryBarrel
primaryRemaining primaryNext primaryBurstSlot primaryGuidanceTarget primaryBarrel
secondaryLockTarget secondaryLockProgress secondaryLockSlot secondaryCharging secondaryChargeElapsed secondaryChargeSlot secondaryChargeFullAt secondaryChargeMultiplier lock missileLockTarget missileLockProgress charging chargeElapsed chargeFullAt lastEnergyUse skillReady`).split(/\s+/);
const TIMES = new Set(`evasionStartedAt evasionUntil lastBoostTap psToggleReady opticalReady cloakStartedAt idleSuppressedUntil restPoseUntil secondaryReloadStart secondaryClipStart secondaryClipUntil systemStartedAt systemUntil systemReady flightReady transformReady walkStart switchStart switchUntil clipStart animationEnd locomotionStart lastMeleeEnd reloadStart secondaryReady secondaryNext primaryNext secondaryChargeFullAt chargeFullAt lastEnergyUse skillReady`.split(' '));
export const PILOT_EVENTS = new Set(['emergencyEvasion','meleeStart','transformToggle','systemStart','systemEnd','flightToggle','fire','boostStart','landing','dryFire','reloadStart','reloadEnd','switchMelee','switchRanged','chargeStart','chargeReady','missileLockReady']);
export function pilotState(actor, offset=0) {
 const out={};
 for(const key of PILOT_FIELDS) if(actor[key]!==undefined) out[key]=structuredClone(actor[key]);
 if(actor.input){const i=actor.input;out.hqActiveInput=!!(Math.hypot(i.x||0,i.y||0)>.01||i.boost||i.fire||i.secondary||i.skill);}
 for(const key of TIMES) if(Number.isFinite(out[key])&&out[key]>0)out[key]+=offset;
 for(const key of ['weaponReady','lastShot','firePoseStart'])if(out[key])out[key]=out[key].map(t=>t>0?t+offset:t);
 if(out.vehicleSweep){out.vehicleSweep.start+=offset;out.vehicleSweep.until+=offset;}
 if(out.artillery){out.artillery.startedAt+=offset;out.artillery.next+=offset;out.artillery.until+=offset;}
 if(out.attack)for(const key of ['hitAt','endAt'])out.attack[key]+=offset;
 if(out.meleeTransition)out.meleeTransition.start+=offset;
 for(const state of Object.values(out.sharedWeaponState||{}))for(const key of FORM_TIME_FIELDS)if(Number.isFinite(state[key])&&state[key]>0)state[key]+=offset;
 return out;
}
// Incapacitated pilots retain motion ownership, never combat/outcome ownership.
export const DISABLED_MOTION_FIELDS='x y angle vx vy moveVX moveVY moveAngle moving boosting walkSpeed elevation verticalSpeed disabledMotion heat overheated'.split(' ');
export function disabledMotionState(a){return Object.fromEntries(DISABLED_MOTION_FIELDS.filter(k=>a[k]!==undefined).map(k=>[k,structuredClone(a[k])]));}
export function receivePilot(world,id,packet) {
 const a=world.actors.get(id);
 if(!a||a.bot||(a.awaitingSortie&&(a.hp>0||a.exploded))||a.entryActive||world.match.ended||world.match.phase&&world.match.phase!=='active')return false;
 if(!packet||!Number.isFinite(packet.time)||!Number.isSafeInteger(packet.seq)||packet.seq<=(a.pilotSeq??-1)||packet.deployedAt!==a.deployedAt)return false;
 const control=packet.state;
 if(!control||!['x','y','angle'].every(k=>Number.isFinite(control[k])))return false;

 const requestedEvasion=control.evasionSerial||0;
 if(requestedEvasion>(a.evasionSerial||0)){
  if(!Number.isSafeInteger(requestedEvasion)||requestedEvasion!==(a.evasionSerial||0)+1||(packet.counterRevision||0)!==(a.counterRevision||0)||!Number.isFinite(control.evasionAngle)||!startEvasion(world,a,unitData(world.data,a),{x:Math.cos(control.evasionAngle),y:Math.sin(control.evasionAngle)},requestedEvasion))return false;
 }
 if(a.clash){
  if(packet.clash?.id===a.clash.id&&Number.isSafeInteger(packet.clash.presses)&&packet.clash.presses>=0&&packet.clash.presses<=1000)a.clashTapCount=Math.max(a.clashTapCount||0,packet.clash.presses);
  a.pilotSeq=packet.seq;a.clientControlled=true;return true;
 }
 const disabled=a.hp<=0?'dead':a.stun?'stun':null;
 if(disabled||packet.disabled){
  if((packet.counterRevision||0)!==(a.counterRevision||0))return false;
  if(!disabled||packet.disabled?.kind!==disabled||packet.disabled.clipStart!==a.clipStart||(disabled==='stun'&&packet.disabled.stunUntil!==a.stunUntil))return false;
  const motion=disabledMotionState(control);
  for(const [key,value]of Object.entries(motion))if(key==='disabledMotion'?value!=null&&![value.x,value.y].every(Number.isFinite):typeof value==='number'&&!Number.isFinite(value))return false;
  Object.assign(a,motion);a.moving=a.boosting=false;a.pilotSeq=packet.seq;a.clientControlled=true;
  return true; // Ignore queued shots, events, ammo, attacks and health while disabled.
 }
 // Server resolves incoming damage and counter activation. Stale pilot poses cannot undo it.
 if((packet.counterRevision||0)!==(a.counterRevision||0)){
   Object.assign(a,disabledMotionState(control));a.pilotSeq=packet.seq;return true;
 }
 const shifted=pilotState(control,world.time-packet.time);
 if(shifted.systemId){const spec=unitData(world.data,a).unit.abilities?.find(s=>s.id===shifted.systemId);armSystemExpiry(a,spec,world.time);if(spec?.selfDestruct)shifted.systemUntil=a.systemDetonateAt;}
 if(requestedEvasion!==(a.evasionSerial||0))for(const key of ['evasionSerial','evasionStartedAt','evasionUntil','evasionAngle'])delete shifted[key];
 const key=control.attack?`${packet.deployedAt}:${control.clipStart}:${control.attack.slot}:${control.attack.comboIndex}:${!!control.attack.skill}`:null;
 if(shifted.attack){
  // A new pose packet must not make the same swing damage a target twice.
  shifted.attack.hitIds=key===a.pilotAttackKey?(a.attack?.hitIds||[]):[];
  shifted.attack.hitBuildings=key===a.pilotAttackKey?(a.attack?.hitBuildings||[]):[];
 }
 shifted.en=Math.min(unitData(world.data,a).unit.stats.en,shifted.en+Math.max(0,(a.hqEnergyGranted||0)-(shifted.hqEnergySeen||0)));
 shifted.en=Math.max(0,shifted.en-Math.max(0,(a.psEnergySpent||0)-(shifted.psEnergySeen||0)));
 if(a.cloakBrokenAt>=(shifted.cloakStartedAt??-Infinity))shifted.opticalCloaked=false;
 Object.assign(a,shifted);a.pilotAttackKey=key;a.pilotSeq=packet.seq;a.clientControlled=true;
 const model=unitData(world.data,a);
 for(const p of packet.shots||[]){
  if(!model.weapons[p.slot]||world.map?.environment==='space'&&model.weapons[p.slot]?.mortar||isMeleeSlot(model,p.slot)||![p.x,p.y,p.angle,p.speed,p.life].every(Number.isFinite))continue;
  world.projectiles.push(Object.assign(world.projectilePool.acquire(),p,{id:++world.serial,owner:id,unitId:a.unitId,t:world.time}));
  a.spawnProtectedUntil=0;
 }
 for(const e of packet.events||[]){
  if(!PILOT_EVENTS.has(e.type)||e.type==='emergencyEvasion')continue;
  world.event(e.type,{...e,id:++world.serial,t:world.time,actor:id,unitId:a.unitId});
  if(e.type==='fire')a.spawnProtectedUntil=0;
  if(e.type==='systemStart')recoverSystemHp(a,model.unit,model.unit.abilities?.find(s=>s.id===e.ability));
 }
 for(const contact of packet.contacts||[]){
  const target=world.actors.get(contact.id);
  if(target&&world.enemy(a,target)&&!contact.counter)world.damage(target,a,model.skills[0],contact.angle);
 }
 return true;
}
