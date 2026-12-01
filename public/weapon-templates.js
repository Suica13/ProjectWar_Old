import {alignBeamPresentation} from './beam-presentation.js';
import {applyDamageProfile} from './damage-profile.js';
import {initializeAccuracy} from './weapon-accuracy.js';
import {applyWeaponParameters} from './weapon-parameters.js';
import {splashRadii} from './splash.js';
import {initializeWeaponDefaults} from './weapon-import-defaults.js';
import {applyWeaponFamilyDefaults} from './weapon-family-defaults.js';
import {weaponTemplateName} from './weapon-template-catalog.js';
// Preserve native weapon display switches per damaging animation stage.
export function meleeDisplayIndices(w){
 const stages=[];let stage=null,index=w.displayIndex??1;
 for(const step of w.attack?.steps||[]){
  if(step.animation){stage={};stages.push(stage);}
  if(step.weaponDisplayIndex!=null)index=step.weaponDisplayIndex;
  if(step.shots){if(!stage){stage={};stages.push(stage);}stage.displayIndex??=index;}
 }
 return stages.filter(s=>s.displayIndex!=null).map(s=>s.displayIndex);
}
﻿// Compile reusable behavior while keeping each weapon's art and balance editable.
export function resolveWeaponTemplates(armory){
 for(const entry of Object.values(armory.weapons)){
  initializeWeaponDefaults(entry,armory.templates?.importDefaults);
  const w=entry.weapon,template=armory.templates?.[w.template];
  w.continuousFirePose=!w.mortar&&(w.category==='missile'||entry.mountType==='fixed'&&w.category==='machine_gun');
  if(template?.type==='melee'){
   w.combos=template.stages.map((stage,i)=>({...armory.templates.meleeDefaults,...stage,
    beamDamage:w.damageComponents?.beam||0,shellDamage:w.damageComponents?.shell||0,cqbDamage:w.damageComponents?.melee||0,
    dpDamage:w.nativePayload?.DpDamage||0,swingEffects:w.meleeEffects?.[i]||[]}));
   w.clip=w.combos[0].clip;
  }
  if(entry.nativeMeleeSource){
   w.swingAnchor??='weapon';
   for(const combo of w.combos||[])if(/_(Thrust|Dash)_/.test(combo.clip))combo.swingEffects=combo.swingEffects.map(id=>id.replace('Cqb_Fire_1_','Cqb_Fire_2_'));
  }
  if(w.type!=='melee'){let index=w.displayIndex??0;for(const step of w.attack?.steps||[]){if(step.weaponDisplayIndex!=null)index=step.weaponDisplayIndex;if(step.shots)break;}w.readyDisplayIndex=index;}
  if(w.type==='melee'&&w.combos){const indices=meleeDisplayIndices(w);for(const [i,c]of w.combos.entries())c.displayIndex=indices[i]??w.displayIndex??1;}
  if(w.counter?.active){const branch=armory.templates.meleeCounters?.[w.counter.branch];if(branch){w.counter.stage={...armory.templates.meleeDefaults,...branch.stage,dpDamage:w.nativePayload?.DpDamage||0,displayIndex:w.displayIndex??1,swingEffects:w.meleeEffects?.[0]||[]};entry.presentation.animations[w.counter.stage.clip]=structuredClone(branch.animation);}}
  if(w.counter&&!w.counter.active)delete w.counter;
  if(w.type==='melee'&&w.combos&&!w.actionWeapon&&!w.projectile?.tether){
   const branch=armory.templates.meleeCounters?.[/Dual|Double|Twin/.test(w.template||w.id)?'dual':'single'];
   if(branch){w.clashFinish={...armory.templates.meleeDefaults,...branch.stage,displayIndex:w.displayIndex??1,swingEffects:w.meleeEffects?.[0]||[]};entry.presentation.animations[w.clashFinish.clip]=structuredClone(branch.animation);}
  }

  if(w.balanceTemplate)continue;
  if(w.projectile?.tether&&/HeatRod/.test(w.id))w.statusStun=2;
  if(/Flamethrower/.test(w.id)){w.statusBurn=w.nativePayload?.BurnedDamage||3;w.flame={duration:w.nativePayload?.ProjectileLife||4.5,pulses:w.nativePayload?.ProjectileAttackTimes||12,range:300,halfAngle:.32,effect:'Flamethrower_Fire_1'};w.fireMode='semi';w.icon='ui/weapon-icons/FlameThrower_1.png';w.tuning.interval=w.nativeTiming?.cooldown||9;w.burst={count:1,interval:.1,cooldown:w.tuning.interval};delete w.volley;w.muzzleEffects=[];delete w.projectile.trail;w.hitEffect='Burned_1';}
  if(w.mortar){
   w.mortar.blastRadius=splashRadii(w).outer;
   let time=0;const schedule=[],animations=[];
   for(const step of w.attack?.steps||[]){time+=step.delay||0;if(step.animation)animations.push({time,clip:step.animation});for(let i=0;i<(step.shots||0);i++)schedule.push({time,barrel:step.muzzleIndex||0});}
   if(schedule.length)Object.assign(w.mortar,{schedule,animations:w.mortar.animations?.length?w.mortar.animations:animations,count:schedule.length,channel:Math.max(time,w.nativeTiming?.duration||0)});
  }
  if(w.category==='beam_gun'&&!/^EF_(BeamSprayGun|BeamGun)(?:_Lv\d+)?$/.test(w.id))w.category='beam_rifle';
  if(/^Common_Grenade_/.test(w.id)){
   w.projectile.groundTarget=true;delete w.projectile.trail;delete w.volley;w.burst={count:1,interval:0,cooldown:w.tuning.interval};
   let release=0;for(const step of w.attack?.steps||[]){release+=step.delay||0;if(step.shots)break;}
   w.tuning.windup=release;w.secondaryWindup=release;w.throwRelease=release;
  }
  if(w.category==='shell_shotgun'){
   w.template='shell_shotgun';w.fireMode='semi';w.pellets=w.nativeTiming?.projectiles||8;
   w.projectile.spreadDegrees=(w.nativePayload?.offsetRandomDir||9)*2;
   delete w.volley;delete w.burst;
  }
  if(w.category==='machine_gun'){
   w.template='machine_gun_auto';w.fireMode='auto';delete w.volley;
  }else if(w.category==='beam_rifle'){
   w.template=w.chargeSeconds?'beam_rifle_charge':'beam_rifle_single';w.fireMode=w.chargeSeconds?'charge':'semi';
   delete w.volley;delete w.burst;w.pellets=1;
  }else if(['missile','cannon'].includes(w.category)){
   const handheld=entry.mountType==='handheld';
   w.template=w.category+'_'+(handheld?'handheld':'mounted');
   let time=0;const shots=[];
   for(const step of w.attack?.steps||[]){time+=step.delay||0;for(let i=0;i<(step.shots||0);i++)shots.push({time,barrel:step.muzzleIndex||0});}
   if(!shots.length)shots.push({time:0,barrel:0});
   const origin=shots[0].time;
   w.fireCycle=shots.map(s=>({time:s.time-origin,barrel:s.barrel}));
   if(handheld&&w.category==='cannon'){
    w.fireCycle=[{time:0,barrel:0}];
    const base=Object.values(armory.weapons).find(e=>e.weapon.id==='EF_180mmCannon')?.weapon;
    if(base){w.tuning={...w.tuning,interval:base.tuning.interval,windup:base.tuning.windup};w.projectile={...w.projectile,groundTarget:false};}
   }
   const count=w.fireCycle.length;
   w.tuning.reload=w.tuning.reload>0?w.tuning.reload:2.5;
   w.tuning.magazine=count*(handheld&&w.category==='missile'?1:3);
   w.energyMode='magazine';w.infiniteAmmo=false;delete w.heat;
   w.energyCost=0;w.reloadEnergy=(w.en??0)*3;
   w.volley={count,interval:count>1?w.fireCycle[1].time:0,schedule:w.fireCycle};
   // Q-triggered fixed armaments retain their independent one-cycle activation.
   w.burst={...w.burst,count,interval:count>1?Math.max(.01,w.fireCycle.at(-1).time/(count-1)):.1,cooldown:w.tuning.interval};
  }
 }
 applyWeaponFamilyDefaults(armory);
 for(const entry of Object.values(armory.weapons))entry.weapon.template=weaponTemplateName(entry);
 for(const entry of Object.values(armory.weapons))for(const[path,value]of Object.entries(entry.weapon.editorOverrides||{})){const keys=path.split('.');if(keys.some(k=>['__proto__','prototype','constructor'].includes(k)))throw Error('Invalid override');let obj=entry.weapon;for(const k of keys.slice(0,-1))obj=obj[k]??={};obj[keys.at(-1)]=structuredClone(value);}
 for(const entry of Object.values(armory.weapons))applyWeaponParameters(entry);
 for(const entry of Object.values(armory.weapons)){initializeAccuracy(entry.weapon);applyDamageProfile(entry.weapon);alignBeamPresentation(entry.weapon);if(entry.weapon.nativeProjectilePresentation&&entry.weapon.category==='missile')Object.assign(entry.weapon.projectile,entry.weapon.nativeProjectilePresentation);}
 return armory;
}
