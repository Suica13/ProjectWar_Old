import {isHoverUnit} from './movement-profile.js';
import {CLASH_ANIMATION,defaultClashAnimation} from './animation-editor-model.js';
import {phaseActive} from './phase-shift.js';
import {exhaustMounts,permanentExhaust} from './propulsion-mounts.js';
import {vehiclePose} from './vehicle-controller.js';
import {meleeTexture} from './melee-texture.js';
import {blade,drawBladeGlow,beamMelee,meleeLayer,meleeGrip} from './melee-blade.js';
import {waterAt} from './water-map.js';
import {elevationScale} from './elevation-presentation.js';
import {isSubmerged} from './water-map.js';
import {isMeleeSlot,meleeAction,primaryPoseActive,activeMeleeCombo} from './weapon-state.js';
import { ENTRY_STYLES, LANDING_SETTLE } from "./entry-animation.js";
import { unitData } from "./catalog.js";
import { LOWER_BONES, locomotionKey, clipTime } from "./animation-state.js";
import {
  localizePose,
  resolveRig,
  retargetPose,
  migrateRig,
  BONE_NAMES,
} from "./rig.js";
import { assetUrl } from "./assets.js";
const resolved = new WeakMap();
const reloadRigs = new WeakMap();
const compiledCurves=new WeakMap();
// Compile curve coefficients once; sampling does no keyframe-array scans or powers.
export function sample(animation,time){
 const result={},curves=animation?.curves;if(!curves)return result;
 let tracks=compiledCurves.get(curves);
 if(!tracks){
  tracks=Object.entries(curves).map(([bone,fields])=>{
   const defaults={},animated=[];
   for(const [field,points] of Object.entries(fields)){
    const first=points[0][1],last=points.at(-1)[1],segments=[];
    let constant=first===last;
    defaults[field]=first;
    for(let j=0;j<points.length-1;j++){
     const p=points[j],q=points[j+1],duration=q[0]-p[0];
     const step=p.length>=4&&(p[3]===null||q[2]===null),cubic=p.length>=4&&q.length>=4;
     const m=duration*p[3],n=duration*q[2];
     const a=step?0:cubic?2*p[1]-2*q[1]+m+n:0;
     const b=step?0:cubic?-3*p[1]+3*q[1]-2*m-n:0;
     const c=step?0:cubic?m:q[1]-p[1];
     constant &&= p[1]===first && a===0 && b===0 && c===0 && duration>0;
     segments.push({end:q[0],start:p[0],inverse:1/duration,a,b,c,d:p[1]});
    }
    if(!constant)animated.push({field,first,last,start:points[0][0],end:points.at(-1)[0],segments});
   }
   return {bone,defaults,animated};
  });
  compiledCurves.set(curves,tracks);
 }
 for(const {bone,defaults,animated} of tracks){
  const target=result[bone]={...defaults};
  for(const {field,last,start,end,segments} of animated){
   if(time<=start)continue;
   if(!(time<=end)){target[field]=last;continue;}
   let lo=0,hi=segments.length-1;
   while(lo<hi){const mid=(lo+hi)>>1;if(segments[mid].end<time)lo=mid+1;else hi=mid;}
   const s=segments[lo],u=(time-s.start)*s.inverse;
   target[field]=((s.a*u+s.b)*u+s.c)*u+s.d;
  }
 }
 return result;
}
const worldBoneCache=new WeakMap(),localizedPoses=new WeakMap();
export function transform(unit,layer,angle,pose){
 if(unit.rig?.version===2&&pose.$space!=='local'){
  let hit=localizedPoses.get(pose);if(!hit||hit.unit!==unit){hit={unit,pose:localizePose(unit,pose)};localizedPoses.set(pose,hit);}pose=hit.pose;
 }
 let cache=worldBoneCache.get(pose);
 if(!cache||cache.unit!==unit){cache={unit,angle:NaN,bones:new Map()};worldBoneCache.set(pose,cache);}
 if(cache.angle!==angle){cache.angle=angle;cache.co=Math.cos(angle);cache.si=Math.sin(angle);cache.bones.clear();}
 let b=cache.bones.get(layer.bone);
 if(!b){let x,y,dir,height;
  if(unit.rig?.version===2){if(!resolved.has(pose))resolved.set(pose,resolveRig(unit,pose));const source=resolved.get(pose)[layer.bone];if(!source)throw Error(`Missing bone: ${layer.bone}`);x=source.x;y=source.y;dir=source.dir;height=source.height;}
  else{const source=unit.skeleton[layer.bone],p=pose[layer.bone]||{};x=source.x+(p.x||0);y=source.y+(p.y||0);dir=(source.endDirOffset||0)+(source.drawDirOffset||0)+(p.dir||0);height=p.height||0;}
  const r=angle+(unit.rig?.version===2?dir*Math.PI/180:dir*(Math.PI/180));b={x:cache.co*y-cache.si*x,y:cache.si*y+cache.co*x,r,c:Math.cos(r),s:Math.sin(r),height};cache.bones.set(layer.bone,b);
 }
 const o=layer.offset||{};
 return {x:b.x+b.c*(o.y||0)-b.s*(o.x||0),y:b.y+b.s*(o.y||0)+b.c*(o.x||0)-(layer.height||0)-b.height,rotation:b.r+Math.PI/2+(unit.rig?.version===2?(layer.rotation||0)*Math.PI/180:(layer.rotation||0)*(Math.PI/180)),scaleX:(layer.scale??1)*(layer.scaleX??1),scaleY:(layer.scale??1)*(layer.scaleY??1)};
}

export function actorPose(data, a, time) {
  const clip = data.animations[meleeAction(data,a) ? "Common_Idle" : a.clip],
    elapsed = a.clip==='Common_Idle'&&!a.preview&&time<(a.idleSuppressedUntil||0)?0:Math.max(0, time - a.clipStart);
  const pose = sample(
    clip,
    clip
      ? a.clipOnce || (a.attack && a.attack.slot !== 2) || a.hp <= 0
        ? Math.min(elapsed, clip.duration)
        : elapsed % clip.duration
      : 0,
  );
  // Native MOD keys at 1x. No extra lower-body steering.
  if (a.moving && !a.boosting && !a.stun && a.hp > 0) {
    const walk = data.animations[(a.inSpace||a.hoverMovement) ? "OnMoving" : "OnMovingWalk"];
    const legs = sample(walk, Math.max(0, time - a.walkStart) % walk.duration);
    for (const bone of ["LeftFoot", "RightFoot", "LeftLeg", "RightLeg"])
      pose[bone] = legs[bone] || {};
  }
  return pose;
}
export function runtimePose(data, key, elapsed, loop = false) {
  const clip = data.runtimeAnimations?.[key];
  if (!clip)
    return localizePose(data.unit, sample(data.animations[key], elapsed));
  return retargetPose(
    data.unit,
    clip,
    sample(clip, clipTime(clip, elapsed, loop)),
  );
}
export function actorLocalPose(data, a, time) {
  const animationModel=unitData(data,a);
  if(a.clash&&a.hp>0){
    const clip=animationModel.unit.animationOverrides?.[CLASH_ANIMATION]||defaultClashAnimation;
    const age=Math.max(0,time-a.clash.startedAt),pose=sample(clip,clip.loop?age%clip.duration:Math.min(age,clip.duration));
    if(clip.space==='local')pose.$space='local';
    return animationModel.unit.rig?.version===2&&clip.space!=='local'?localizePose(animationModel.unit,pose):pose;
  }
  const customKey=a.preview?a.clip:a.hp<=0?'Common_Dead':a.stun?a.clip:a.attack?a.clip:a.guarding?'Guard':a.moving||a.boosting?(animationModel.unit.rig?.version===1?(a.boosting?'OnMoving':'OnMovingWalk'):locomotionKey(a)):'Common_Idle';
  const override=animationModel.unit.animationOverrides?.[customKey];
  if(override){
    const age=customKey==='Common_Idle'&&time<(a.idleSuppressedUntil||0)?0:Math.max(0,time-a.clipStart),pose=sample(override,override.loop?age%override.duration:Math.min(age,override.duration));
    if(override.space==='local')pose.$space='local';
    return animationModel.unit.rig?.version===2&&override.space!=='local'?localizePose(animationModel.unit,pose):pose;
  }

  if(a.counterStance&&!a.attack&&!a.stun&&a.hp>0)return actorLocalPose(data,{__proto__:a,counterStance:null,guarding:true},time);
  data = unitData(data, a);
  if(a.artillery&&!a.stun&&a.hp>0){
    const job=a.artillery,w=data.weapons[job.slot],age=Math.max(0,time-job.startedAt);
    const stage=[...(w?.mortar?.animations||[])].reverse().find(s=>s.time<=age);
    const clip=data.animations[stage?.clip||w?.clip];
    if(clip){const pose=sample(clip,Math.min(clip.duration,Math.max(0,age-(stage?.time||0))));return data.unit.rig?.version===1?pose:localizePose(data.unit,pose);}
  }
  if(data.unit.vehicleController)return vehiclePose(data.unit,a);
  if(a.attack?.skill&&a.hp>0){
    const clip=data.animations[data.skills[0].clip],age=Math.max(0,time-a.clipStart);
    const pose=sample(clip,Math.min(clip.duration,Math.min(age,.24)*1.25));
    return data.unit.rig?.version===1?pose:localizePose(data.unit,pose);
  }
  if(!a.secondaryPoseSample&&!a.entryActive&&!primaryPoseActive(data,a,time)&&!a.guarding&&!a.stun&&a.hp>0&&time<(a.secondaryClipUntil||0)){
    const base=actorLocalPose(data,{__proto__:a,secondaryPoseSample:true},time),clip=data.animations[a.secondaryClip];
    if(clip){const age=Math.max(0,time-a.secondaryClipStart),raw=sample(clip,age),shot=data.unit.rig?.version===1?raw:localizePose(data.unit,raw),pose={...base};
      for(const [bone,value]of Object.entries(shot))if(!a.moving||![...LOWER_BONES,"Pelvis","LeftLeg","RightLeg","LeftFoot","RightFoot"].includes(bone))pose[bone]=value;
      return blendPose(base,pose,Math.min(1,age/.06,Math.max(0,(a.secondaryClipUntil-time)/.12)));
    }
  }
  // Brake with the unit's native reversing thrust clip before touchdown.
  const landingAge=a.entryLandedAt==null?Infinity:time-a.entryLandedAt;
  if(!a.entryPoseSample && a.hp>0 && !a.stun && (a.entryActive||landingAge<LANDING_SETTLE)){
    const start=a.entryAnimationStart??a.clipStart,age=Math.max(0,time-start);
    const base={__proto__:a,entryPoseSample:true,clipStart:start,locomotionStart:start,attack:null,boosting:true,moving:true};
    const brakeAt=(ENTRY_STYLES[a.entryStyle]||ENTRY_STYLES.slide).duration*.75;
    const poseTime=a.entryActive?time:start+(ENTRY_STYLES[a.entryStyle]||ENTRY_STYLES.slide).duration;
    const forward=actorLocalPose(data,{__proto__:base,moveAngle:a.angle},poseTime);
    const reverse=actorLocalPose(data,{__proto__:base,moveAngle:a.angle+Math.PI,clipStart:start+brakeAt,locomotionStart:start+brakeAt},poseTime);
    const braking=blendPose(forward,reverse,(age-brakeAt)/(.08/1.5));
    if(a.entryActive)return braking;
    const grounded=actorLocalPose(data,{__proto__:a,entryPoseSample:true},time);
    // Keep braking through touchdown. New player actions can interrupt immediately.
    const acting=a.moving||a.attack||a.guarding||a.charging||a.scoped||a.reload>0||a.switchUntil>time;
    const progress=acting?landingAge/.08:Math.max(0,(landingAge-1)/(LANDING_SETTLE-1));
    return blendPose(braking,grounded,progress);
  }
  if(!a.restPoseSample&&!a.entryActive&&a.hp>0&&!a.stun&&!a.moving&&!a.boosting&&!a.flying&&!a.guarding&&!primaryPoseActive(data,a,time)&&time<(a.restPoseUntil||0)){
    const start=a.restPoseUntil-1.35,holdTime=start;
    const from=actorLocalPose(data,{__proto__:a,restPoseSample:true,boosting:true,moving:true,locomotionStart:start-.2},holdTime);
    const to=actorLocalPose(data,{__proto__:a,restPoseSample:true},time);
    return blendPose(from,to,(time-start-1)/.35);
  }
  const systemAge=time-(a.systemStartedAt??-100),systemClip=data.animations.Common_System_A;
  if(a.systemId&&a.hp>0&&!a.stun&&systemClip&&systemAge>=0&&systemAge<systemClip.duration&&!a.attack&&!a.guarding){
    const pose=sample(systemClip,systemAge);return data.unit.rig?.version===1?pose:localizePose(data.unit,pose);
  }
  if (data.unit.rig?.version === 1) return legacySideBoostPose(data,a,time,originalPose(data, a, time));
  if (!data.runtimeAnimations)
    return localizePose(data.unit, actorPose(data, a, time));
  const elapsed = Math.max(0, time - a.clipStart);
  const locomotion = locomotionKey(a);
  const locomotionElapsed =
    a.moving && !a.boosting
      ? Math.max(0, time - a.walkStart)
      : a.boosting
        ? Math.max(0, time - (a.locomotionStart ?? a.clipStart))
        : elapsed;
  let key =
    a.hp <= 0
      ? "Common_Dead"
      : a.stun
        ? a.stun === "stun" && data.animations.Common_Stun ? "Common_Stun" : a.stun === "down"
          ? "Common_Stagger"
          : "Common_Daze"
        : a.guarding && !a.boosting && !a.moving
          ? "Guard"
          : locomotion;
  // Preview explicitly selected clips, including source fallback clips.
  if (a.preview) key = a.clip;
  let pose = runtimePose(
    data,
    key,
    a.preview ? elapsed : key==='Common_Idle'&&time<(a.idleSuppressedUntil||0)?0:locomotionElapsed,
    !!a.preview || (!a.stun && a.hp > 0 && !a.boosting),
  );
  if (a.hp <= 0 || a.stun || a.preview) return pose;
  if (a.guarding) {
    const guard = runtimePose(data, "Guard", elapsed, true);
    for (const bone of Object.keys(guard))
      if (bone !== "$space" && !LOWER_BONES.includes(bone))
        pose[bone] = guard[bone];
  }
  let action = null,
    actionElapsed = elapsed;
  if (a.switchUntil > time && data.weapons[a.slot]?.switchAnimation !== false) {
    action = "Switch";
    actionElapsed =
      ((time - a.switchStart) * data.runtimeAnimations.Switch.duration) /
      (a.switchUntil - a.switchStart);
  } else if (a.reload > 0) {
    action = "Reload";
    const age = Math.max(0, time - (a.reloadStart || 0));
    actionElapsed =
      (data.runtimeAnimations.Reload.duration * age) /
      Math.max(0.001, age + a.reload);
  } else if (meleeAction(data,a)) {
    action =
      activeMeleeCombo(data,a)?.clip || "Common_Melee_A";
    actionElapsed =
      (elapsed * data.runtimeAnimations[action].duration) /
      (a.attack.duration || data.melee.duration);
  } else if(a.counterStance&&data.weapons[a.slot]?.counter?.active){
    action=data.weapons[a.slot].counter.stage.clip;
    actionElapsed=Math.max(.01,(data.weapons[a.slot].counter.stage.sourceWindup||.2)*.65);
  } else if(a.scoped&&!a.guarding&&!a.stun){
    action="Common_Shoot_A2";actionElapsed=data.runtimeAnimations.Common_Shoot_A2.duration;
  } else if (a.attack?.slot === 1 && !a.attack.emitted) {
    action = "ShootStart";
    actionElapsed =
      (elapsed * data.runtimeAnimations.ShootStart.duration) /
      Math.max(0.001, a.attack.windup || 0.15);
  } else if (
    a.slot === 1 &&
    !a.guarding &&
    a.lastShot &&
    time - a.lastShot[1] >= 0 && time - a.lastShot[1] < (data.weapons[1]?.shotHold??2)+.15
  ) {
    const since = time - a.lastShot[1];
    if (since < (data.weapons[1]?.shotHold??2)) {
      action = "Common_Shoot_A2";
      actionElapsed =
        Math.min(1, since / 0.15) *
        data.runtimeAnimations.Common_Shoot_A2.duration;
    } else {
      action = "ShootEnd";
      actionElapsed =
        ((since - (data.weapons[1]?.shotHold??2)) / 0.15) * data.runtimeAnimations.ShootEnd.duration;
    }
  }

  if (action) {
    let upper = runtimePose(data, action, actionElapsed);
    if (meleeAction(data,a) && elapsed < 0.08) {
      const previousCombo = (a.lastMeleeCounter?data.weapons[a.lastMeleeSlot??0].counter?.stage:data.weapons[a.attack?.slot??a.lastMeleeSlot??0].combos?.[a.lastMeleeCombo]);
      const from =
        previousCombo && time - a.lastMeleeEnd < 0.2
          ? runtimePose(
              data,
              previousCombo.clip,
              data.runtimeAnimations[previousCombo.clip].duration,
            )
          : pose;
      upper = blendPose(from, upper, elapsed / 0.08);
    }
    for (const [bone, values] of Object.entries(upper))
      if (bone !== "$space" && !LOWER_BONES.includes(bone)) pose[bone] = values;
  } else if (!a.guarding && time - a.lastMeleeEnd < 0.14) {
    const combo = (a.lastMeleeCounter?data.weapons[a.lastMeleeSlot??0].counter?.stage:data.weapons[a.attack?.slot??a.lastMeleeSlot??0].combos?.[a.lastMeleeCombo]);
    if (combo) {
      const end = runtimePose(
        data,
        combo.clip,
        data.runtimeAnimations[combo.clip].duration,
      );
      const faded = blendPose(end, pose, (time - a.lastMeleeEnd) / 0.14);
      for (const bone of Object.keys(faded))
        if (bone !== "$space" && !LOWER_BONES.includes(bone))
          pose[bone] = faded[bone];
    }
  }
  return pose;
}
// Reuse Duel's authored side clips through a parent-local rig, then return
// model-space transforms for legacy sprites (including their weapon mounts).
function legacySideBoostPose(data,a,time,base){
  if(a.preview||a.hp<=0||a.stun||!a.moving||!(a.boosting||a.inSpace||a.hoverMovement))return base;
  const key=locomotionKey(a);
  if(key!=="BoostLeft"&&key!=="BoostRight")return base;
  const clip=data.runtimeAnimations?.[key];if(!clip)return base;
  if(!reloadRigs.has(data.unit)){const rig=structuredClone(data.unit);migrateRig(rig);reloadRigs.set(data.unit,rig);}
  const rig=reloadRigs.get(data.unit),local=localizePose(rig,base),side=retargetPose(rig,clip,sample(clip,clip.duration));
  const upperBusy=primaryPoseActive(data,a,time)||a.guarding||time<(a.secondaryClipUntil||0)||a.reload>0||a.switchUntil>time;
  const age=Math.max(0,time-(a.locomotionStart??a.clipStart??time)),weight=Math.min(1,age/.12);
  const target={...local};
  for(const [bone,value]of Object.entries(side))if(bone!=="$space"&&(!upperBusy||LOWER_BONES.includes(bone)))target[bone]=value;
  const worlds=resolveRig(rig,blendPose(local,target,weight)),pose={...base};
  for(const [old,name]of Object.entries(BONE_NAMES)){const b=data.unit.skeleton[old],w=worlds[name];if(!b||!w)continue;pose[old]={x:w.x-b.x,y:w.y-b.y,dir:w.dir-(b.endDirOffset||0)-(b.drawDirOffset||0),height:w.height};}
  return pose;
}
export function originalPose(data, a, time) {
  let key = a.preview
    ? a.clip
    : a.hp <= 0
      ? "Common_Dead"
      : a.stun
        ? a.stun === "stun" && data.animations.Common_Stun ? "Common_Stun" : a.stun === "down"
          ? "Common_Stagger"
          : "Common_Daze"
        : a.guarding
          ? "Guard"
          : (a.boosting || a.flying || ((a.inSpace||a.hoverMovement) && a.moving))
            ? Math.cos((a.moveAngle || 0) - a.angle) < 0
              ? "OnMovingReversing"
              : "OnMoving"
            : a.moving
              ? "OnMovingWalk"
              : "Common_Idle";
  let elapsed = Math.max(
    0,
    time - (a.moving && !a.boosting ? a.walkStart : a.clipStart),
  );
  let once = a.hp <= 0 || !!a.stun;
  const locomotion = data.animations[key] || data.animations.Common_Idle;
  const restTime=key==='Common_Idle'&&!a.preview&&time<(a.idleSuppressedUntil||0)?0:elapsed % locomotion.duration;
  let restingPose;const restPose=()=>restingPose??=sample(locomotion,restTime);
  let shotAge = null;

  const shotHold = data.weapons[a.slot]?.shotHold??2;
  if (!a.preview && meleeAction(data,a)) {
    const combo = activeMeleeCombo(data,a);
    key = a.attack.skill ? data.skills[0].clip : combo.clip;
    const age = Math.max(0, time - a.clipStart);
    elapsed = combo.sourceWindup
      ? age < combo.hitStart
        ? (age / combo.hitStart) * combo.sourceWindup
        : combo.sourceWindup + (age - combo.hitStart) * combo.playbackRate
      : age * (combo.playbackRate || 1);
    if (a.attack.skill) {
      const age = Math.max(0, time - a.clipStart);
      elapsed = Math.min(age, 0.24) * 1.25;
    }
    once = true;
  } else if(a.counterStance&&!a.stun&&a.hp>0&&data.weapons[a.slot]?.counter?.enabled){
    const stage=data.weapons[a.slot].counter.stage;key=stage.clip;elapsed=Math.max(.01,(stage.sourceWindup||.2)*.65);once=true;
  } else if(a.attack?.slot>0 && data.weapons[a.slot].throwRelease){
    key=data.weapons[a.slot].clip;elapsed=Math.max(0,time-a.clipStart);once=true;
  } else if((a.scoped || a.charging && a.chargeSlot===a.slot) && a.hp>0 && !a.stun && !a.guarding){
    key=data.weapons[a.slot].clip;elapsed=.3;once=true;
  } else if (
    !a.preview &&
    !a.guarding &&
    !a.stun &&
    a.hp > 0 &&
    a.slot > 0 &&
    time - a.lastShot?.[a.slot] >= 0 &&
    time - a.lastShot?.[a.slot] < shotHold + 0.12
  ) {
    const weapon=data.weapons[a.slot];
    key = (weapon.continuousFirePose?weapon.clip:weapon.shotClips?.[a.primaryBarrel]) || weapon.clip;
    shotAge = time-a.lastShot[a.slot];
    elapsed = time-(weapon.continuousFirePose?(a.firePoseStart?.[a.slot]??a.lastShot[a.slot]):a.lastShot[a.slot])+(weapon.throwRelease||0);
    once = true;
  }
  key ||= 'Common_Idle';
  const clip = data.animations[key] || data.animations.Common_Idle;
  let pose = sample(
    clip,
    key==='Common_Idle'&&!a.preview&&time<(a.idleSuppressedUntil||0)?0:once ? Math.min(elapsed, clip.duration) : elapsed % clip.duration,
  );
  if (a.attack?.skill) {
    const age = Math.max(0, time - a.clipStart);
    const weight = Math.min(1, age / 0.06, Math.max(0, (a.attack.duration - age) / 0.12));
    pose = blendPose(restPose(), pose, weight);
  }
  if (shotAge !== null && shotAge > shotHold)
    pose = blendPose(pose, restPose(), (shotAge - shotHold) / 0.12);
  if (
    meleeAction(data,a) &&
    a.meleeTransition &&
    time - a.meleeTransition.start < 0.1
  ) {
    const from = data.animations[a.meleeTransition.clip];
    pose = blendPose(
      sample(from, a.meleeTransition.sourceTime),
      pose,
      (time - a.meleeTransition.start) / 0.1,
    );
  }
  if (!a.preview && !a.attack && !a.lastAttackSkill && !a.guarding && time - a.lastMeleeEnd < 0.14) {
    const endClip =
      data.animations[
        a.lastAttackSkill
          ? data.skills[0].clip
          : data.weapons[a.attack?.slot??a.lastMeleeSlot??0].combos[a.lastMeleeCombo || 0].clip
      ];
    pose = blendPose(
      sample(endClip, endClip.duration),
      pose,
      (time - a.lastMeleeEnd) / 0.14,
    );
  }
  if (
    !a.preview &&
    a.moving &&
    !a.stun &&
    a.hp > 0 &&
    !meleeAction(data,a) &&
    (a.guarding || a.scoped || key.startsWith("Common_Shoot"))
  ) {
    const legClip = data.animations[a.boosting || a.flying || a.inSpace || a.hoverMovement ? "OnMoving" : "OnMovingWalk"];
    const legs = sample(
      legClip,
      Math.max(0, time - a.walkStart) % legClip.duration,
    );
    for (const bone of [
      "Pelvis",
      "LeftLeg",
      "RightLeg",
      "LeftFoot",
      "RightFoot",
    ])
      if (legs[bone]) pose[bone] = legs[bone];
  }
  if (
    !a.preview &&
    a.hp > 0 &&
    !a.stun &&
    !a.attack &&
    time > a.switchStart &&
    time < a.switchUntil && data.weapons[a.slot]?.switchAnimation !== false
  ) {
    // Add a smooth draw/ready gesture without restarting locomotion. Rotate
    // both legacy model-space tracks around the same shoulder so the sword
    // and hand retain their relative placement throughout the gesture.
    const u = Math.max(
      0,
      Math.min(1, (time - a.switchStart) / (a.switchUntil - a.switchStart)),
    );
    // Reach back smoothly, then follow Duel's authored 125 -> -5 -> 0 draw.
    const reach = Math.min(1, u / 0.22);
    const draw = sample(
      data.switchAnimation,
      Math.max(0, (u - 0.22) / 0.78) * data.switchAnimation.duration,
    );
    const degrees =
      (draw.RightArm?.dir || 0) * reach * reach * (3 - 2 * reach) * 0.35;
    const weight = Math.sin(Math.PI * u) ** 2;
    const weapon=data.weapons[a.slot];
    const dual=(weapon.attack?.steps||[]).some(s=>s.requiredParts?.includes('leftArm')) || /Double/.test(weapon.id);
    for(const side of dual?['Right','Left']:['Right']){
      const sign=side==='Right'?1:-1,turn=degrees*sign;
      const radians=turn*Math.PI/180,arm=data.unit.skeleton[side+'Arm'];
      if(!arm)continue;
      const px=arm.x+(pose[side+'Arm']?.x||0),py=arm.y+(pose[side+'Arm']?.y||0);
      for(const name of [side+'Arm',side+'Weapon',side+'Shoulder']){
        const base=data.unit.skeleton[name];if(!base)continue;
        const p=pose[name]||{},x=base.x+(p.x||0)-px,y=base.y+(p.y||0)-py;
        pose[name]={...p,x:px+Math.cos(radians)*x+Math.sin(radians)*y-base.x-sign*weight,
          y:py-Math.sin(radians)*x+Math.cos(radians)*y-base.y-1.5*weight,dir:(p.dir||0)+turn};
      }
    }
  }
  if (
    !a.preview &&
    a.hp > 0 &&
    !a.stun &&
    a.reload > 0 &&
    a.reloadSlot === a.slot &&
    !(a.switchUntil > time)
  ) {
    if (!reloadRigs.has(data.unit)) {
      const unit = structuredClone(data.unit);
      migrateRig(unit);
      reloadRigs.set(data.unit, unit);
    }
    const unit = reloadRigs.get(data.unit),
      clip = data.runtimeAnimations.Reload;
    const age = Math.max(0, time - a.reloadStart);
    const keys = sample(
      clip,
      (clip.duration * age) / Math.max(0.001, age + a.reload),
    );
    const worlds = resolveRig(unit, retargetPose(unit, clip, keys));
    const action = { ...pose };
    for (const [old, name] of Object.entries(BONE_NAMES)) {
      if (
        ["Pelvis", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot"].includes(old)
      )
        continue;
      const b = data.unit.skeleton[old],
        w = worlds[name];
      action[old] = {
        x: w.x - b.x,
        y: w.y - b.y,
        dir: w.dir - (b.endDirOffset || 0) - (b.drawDirOffset || 0),
        height: w.height,
      };
    }
    pose = blendPose(pose, action, Math.min(1, age / 0.06, a.reload / 0.1));
  }
  return pose;
}
export function blendPose(from, to, weight) {
  const u = Math.max(0, Math.min(1, weight)),
    t = u * u * (3 - 2 * u);
  const result = { $space: "local" };
  for (const bone of new Set([...Object.keys(from), ...Object.keys(to)])) {
    if (bone === "$space") continue;
    result[bone] = {};
    for (const field of ["x", "y", "dir", "height"]) {
      const a = from[bone]?.[field] || 0,
        b = to[bone]?.[field] || 0;
      const delta =
        field === "dir" ? ((((b - a + 540) % 360) + 360) % 360) - 180 : b - a;
      result[bone][field] = a + delta * t;
    }
  }
  return result;
}
// Alternating barrels must not alternate the chassis' lock-on origin.
export function aimingPosition(data,a,slot,time,scale=2.6){
 const m=unitData(data,a).weapons[slot]?.muzzle;
 return m?.mounts?.length>1||m?.mounts?.some(m=>m.alternatingOffsetX)||m?.alternatingOffsetX?a:muzzlePosition(data,a,slot,time,scale);
}
export function muzzlePosition(data, a, slot, time, scale = 2.6) {
  scale*=elevationScale(a);
  data = unitData(data, a);
  const rawMuzzle = data.weapons[slot].muzzle||{bone:"Body",offset:{x:0,y:0}},
    m = rawMuzzle.mounts?.[(a.shotBarrels?.[slot]??a.primaryBarrel??0)%rawMuzzle.mounts.length] || rawMuzzle,
    pose = actorLocalPose(data, a, time);
  if (m.layer) {
    const l = data.unit.layers.find((l) => l.name === m.layer)||{bone:"Body",offset:{x:0,y:0}},
      t = transform(data.unit, l, a.angle, pose);
    const x = m.point.x * t.scaleX,
      y = m.point.y * t.scaleY;
    return {
      x:
        a.x +
        (t.x + Math.cos(t.rotation) * x - Math.sin(t.rotation) * y) * scale,
      y:
        a.y +
        (t.y + Math.sin(t.rotation) * x + Math.cos(t.rotation) * y) * scale,
    };
  }
  const offset = { ...m.offset };
  if (m.alternatingOffsetX && (a.shotBarrels?.[slot]??a.secondaryBarrel??a.primaryBarrel??0) % 2)
    offset.x += m.alternatingOffsetX || 0;
  const t = transform(data.unit, { bone: m.bone, offset }, a.angle, pose);
  return { x: a.x + t.x * scale, y: a.y + t.y * scale };
}
function timeSinceShot(a,time){return (time??a.renderTime??a.poseTime??Infinity)-(a.lastShot?.[a.slot]??-Infinity);}
function displayedWeaponSlot(a,data,time){
 const secondary=data?.weapons[a.secondarySlot];
 return !primaryPoseActive(data,a,time)&&(secondary?.projectile?.tether||secondary?.changeHeldWeapon)&&time<(a.secondaryClipUntil||0)?a.secondarySlot:a.slot??data?.kitSlots?.[a.kit]??1;
}
export function weaponDisplayIndex(a,data,time){
 const slot=displayedWeaponSlot(a,data,time),w=data?.weapons[slot];
 if(meleeAction(data,a)&&!a.attack.skill&&slot===a.attack.slot)return activeMeleeCombo(data,a)?.displayIndex??w?.displayIndex??1;
 return w?.readyDisplayIndex??w?.displayIndex??(isMeleeSlot(data,slot)?1:0);
}
function visibilityVariables(a,data,time){
  const onLand=a.hoverMovement&&!a.inSpace&&!a.entryActive&&(a.elevation||0)>=0&&(a.elevation||0)<=8&&!a.environmentSubmerged&&!waterAt(data?.battleMap,a)&&data?.battleMap?.environment!=="space";
  return {
    artilleryActive: !!a.artillery,
    kit: a.transformed ? (data.unit.abilities?.find(s=>s.type==='transform')?.form.kitMap?.[data.equipmentSpec?.legacy||a.kit]||data.unit.abilities?.find(s=>s.type==='transform')?.form.defaultKit||a.kit) : a.kit || "beam_spray",
    heldAttacking:!!a.clash||!!a.attack||!!a.charging||!!a.scoped||timeSinceShot(a,time)<(data.weapons[a.slot]?.shotHold??2)||displayedWeaponSlot(a,data,time)===a.secondarySlot&&time<(a.secondaryClipUntil||0),
    heldWeapon:
      data?.weapons[displayedWeaponSlot(a,data,time)]?.id,
    weaponDisplayIndex:weaponDisplayIndex(a,data,time),
    shieldVisible: a.shield > 0,
    visorClosed: false,phaseShiftActive:phaseActive(data.unit,a),opticalCamouflage:!!a.opticalCloaked,
    thrustActive: !!data.unit.vehicleController&&data.unit.vehicleController.type!=='tank'&&a.hp>0&&a.moving&&a.boosting,
    moving: !!a.moving && a.hp > 0,
    onLand,
    sustainedThrust: !!data.unit.vehicleController&&data.unit.vehicleController.type!=='tank'&&a.hp>0&&a.moving&&!a.boosting || a.hoverMovement && onLand && a.moving && a.hp > 0,
  };
}
const layerRules=new WeakMap();
export function visible(layer, a, data, time, vars) {
  let rules=layerRules.get(layer);
  if(!rules||rules.data!==data||rules.source!==layer.visibleWhen||a.preview){rules={data,source:layer.visibleWhen,conditions:Object.entries(layer.visibleWhen||{}),hover:/HoverMove/i.test(layer.texture||''),propulsion:/Boost|Thrust/.test(layer.name),ammoSlots:[],tetherSlot:-1};if(data&&(layer.ammoWeapon||layer.tetherWeapon))for(let i=0;i<data.weapons.length;i++){if(data.weapons[i].id===layer.ammoWeapon)rules.ammoSlots.push(i);if(data.weapons[i].id===layer.tetherWeapon&&rules.tetherSlot<0)rules.tetherSlot=i;}layerRules.set(layer,rules);}

  if(layer.shieldMounted&&!(a.shield>0))return false;
  if(layer.ammoWeapon&&data){
    const slots=rules.ammoSlots;
    const loaded=slots.some(slot=>(a.ammo?.[slot]??data.weapons[slot].tuning?.magazine??0)>0&&!(a.reload>0&&a.reloadSlot===slot)&&!(a.secondaryReload>0&&a.secondaryReloadSlot===slot));
    if((layer.ammoState==='empty')===loaded)return false;
  }
  if(layer.hidden||data?.unit.vehicleController&&rules.propulsion)return false;
  if(rules.hover&&(!isHoverUnit(data?.unit)||a.inSpace||data?.battleMap?.environment==="space"||isSubmerged(data?.battleMap,a)||a.flying))return false;
  if(layer.tetherWeapon&&data){
    const slot=rules.tetherSlot,w=data.weapons[slot],tether=w?.projectile?.tether;
    const shot=a.lastShot?.[slot],age=time-shot;
    if(tether&&shot!=null&&age>=0&&age<w.tuning.range/w.tuning.speed+tether.hold+tether.retract)return false;
  }
  if(!rules.conditions.length)return true;
  vars??=visibilityVariables(a,data,time);
  if(a.hoverMovement&&!vars.onLand&&(layer.visibleWhen?.moving||layer.visibleWhen?.sustainedThrust))return false;
  for(const [k,v]of rules.conditions){if(Array.isArray(v)?!v.includes(vars[k]):v&&typeof v==='object'?vars[k]===v.not:vars[k]!==v)return false;}return true;
}
export async function loadImages(data) {
  const units = {},decoded=new Map();
  for (const model of [data, ...Object.values(data.roster || {})]) {
    const images = (units[model.unit.id] = {});
    await Promise.all(
      Object.entries({...model.unit.materials.textures,...Object.assign({},...(model.unit.abilities||[]).map(a=>a.form?.textures||{}))}).map(
        async ([name, file]) => {
          const relative=file.startsWith("@/") ? file.slice(2) : `units/${model.unit.id}/${file}`;
          const url=assetUrl(relative);
          if(!decoded.has(url))decoded.set(url,(async()=>{const image=new Image();image.src=url;await image.decode();const bounds=data.spriteBounds?.[relative];if(bounds&&bounds.width===image.width&&bounds.height===image.height)image.spriteBounds=bounds.frames;return image;})());
          images[name]=await decoded.get(url);
        },
      ),
    );
  }
  return { ...units[data.unit.id], units };
}
// Body and shadow use the same local pose and angle. Reuse exact layer transforms.
const renderTransforms=new WeakMap();
function renderTransform(unit,layer,angle,pose){let entry=renderTransforms.get(pose);if(!entry||entry.unit!==unit||entry.angle!==angle){entry={unit,angle,layers:new Map()};renderTransforms.set(pose,entry);}let t=entry.layers.get(layer);if(!t){t=transform(unit,layer,angle,pose);entry.layers.set(layer,t);}return t;}
const sortedLayers = new WeakMap();
// Body and shadow share visibility decisions within the same sampled actor pose.
const layerVisibility=new WeakMap();
function actorLayerVisibility(a,data,time,pose,cache){let entry=layerVisibility.get(a);if(!entry||entry.data!==data||entry.time!==time||entry.pose!==pose){if(!cache)return {vars:visibilityVariables(a,data,time),layers:null};entry={data,time,pose,vars:visibilityVariables(a,data,time),layers:new Map()};layerVisibility.set(a,entry);}return entry;}
function cachedVisible(layer,a,data,time,entry){if(!entry.layers)return visible(layer,a,data,time,entry.vars);if(!entry.layers.has(layer))entry.layers.set(layer,visible(layer,a,data,time,entry.vars));return entry.layers.get(layer);}

export function drawActor(ctx, data, images, a, time, scale = 2.6, crowded = false, presentation = null) {
  scale*=presentation?.heightScale??elevationScale(a);
  const shadowPass=presentation?.shadowPass??a.shadowPass;
  if(a.opticalCloaked&&shadowPass)return;
  data = unitData(data, a);
  images = images.units?.[data.unit.id] || images;
  const pose = a.staticPose ? {} : presentation?.pose ?? a.renderPoseOverride ?? actorLocalPose(data, a, time);
  ctx.save();
  ctx.translate((presentation?.x??a.x)+(presentation?.entryOffsetX??a.entryOffsetX??0), (presentation?.y??a.y)+(presentation?.entryOffsetY??a.entryOffsetY??0) - (presentation?.elevation??a.elevation??0));
  ctx.scale(scale, scale);
  let thrustDrawn = false;
  ctx.imageSmoothingEnabled = false;
  let layers = data.unit.layers;
  const system=data.unit.abilities?.find(s=>s.id===a.systemId);
  if(system?.form){
    if(!system.renderLayers){const replacements=new Map(system.form.layers.map(l=>[l.name,l.texture]));system.renderLayers=layers.map(l=>replacements.has(l.name)?{...l,texture:replacements.get(l.name)}:l);}
    layers=system.renderLayers;
  }
  if (!sortedLayers.has(layers)) sortedLayers.set(layers, [...layers].sort((a,b) => a.order-b.order));
  const visibility=actorLayerVisibility(a,data,time,pose,shadowPass);
  const held=data.weapons[a.attack?.slot??a.slot],glowing=!shadowPass&&a.hp>0&&beamMelee(held);
  const bodyOrder=data.unit.vehicleController?Math.min(...layers.map(l=>l.order||0)):(data.unit.layers.find(l=>l.name==="Body")?.order??5);
  for (const layer of sortedLayers.get(layers)) {
    if (
      !thrustDrawn &&
      layer.order >=
        bodyOrder
    ) {
      thrustDrawn = true;
      if (!shadowPass && data.unit.vehicleController?.type!=='tank' && (permanentExhaust(data.unit)||((a.inSpace||data.battleMap?.environment==="space") ? a.moving : (a.boosting||a.flying))) && (permanentExhaust(data.unit)||a.inSpace||data.battleMap?.environment==="space"||!a.overheated || a.attack?.skill || a.systemId&&data.unit.abilities?.find(s=>s.id===a.systemId)?.type==="overboost") && a.hp > 0) drawThrusters(ctx, data, pose, a, time, crowded);
    }
    if (!cachedVisible(layer, a, data, time,visibility)||shadowPass&&(layer.shadowCaster===false||layer.visibleWhen?.sustainedThrust||layer.visibleWhen?.moving||layer.frameFps)) continue;
    const img = images[meleeTexture(layer,a,data)] || images[layer.texture],
      t = renderTransform(data.unit, layer, a.angle, pose),
      frames = layer.frames || 1,
      fw = img.width / frames,
      fh = img.height;
    const frame = layerAnimationFrame(layer,a,time);
    if(a.clash&&meleeLayer(layer,held)&&layer.bone==='RightWeapon'){
      const grip=meleeGrip(held,layer,blade(img,{...layer,frame},false)?.ends);
      if(grip){
        const hand=renderTransform(data.unit,{bone:'RightArm',offset:{x:0,y:7}},a.angle,pose);
        const c=Math.cos(t.rotation),s=Math.sin(t.rotation);
        t.x=hand.x-grip[0]*t.scaleX*c+grip[1]*t.scaleY*s;
        t.y=hand.y-grip[0]*t.scaleX*s-grip[1]*t.scaleY*c;
      }
    }
    const glow=glowing&&meleeLayer(layer,held);
    if(ctx.drawLayer&&!glow){
      const hover=(a.hoverMovement&&(layer.visibleWhen?.moving||layer.visibleWhen?.sustainedThrust)?.9:1);
      ctx.drawLayer(img,frame*fw,fw,fh,t,(layer.alpha??1)*(a.opticalCloaked?.18:1),layer.hueRotate||0,hover);continue;
    }
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.rotation);
    const hoverScale =
      a.hoverMovement &&
      (layer.visibleWhen?.moving || layer.visibleWhen?.sustainedThrust)
        ? 0.9
        : 1;
    ctx.scale(t.scaleX * hoverScale, t.scaleY * hoverScale);
    ctx.globalAlpha = (layer.alpha ?? 1)*(a.opticalCloaked?.18:1);
    if(layer.hueRotate)ctx.filter = `hue-rotate(${layer.hueRotate}deg)`;
    if(glow)drawBladeGlow(ctx,img,{...layer,frame},time);
    presentation?.includeSpriteBounds?.(ctx,fw,fh);
    ctx.drawImage(img, frame * fw, 0, fw, fh, -fw / 2, -fh / 2, fw, fh);
    if(glow)drawBladeGlow(ctx,img,{...layer,frame},time,true);
    ctx.restore();
  }

  ctx.restore();
}

function drawThrusters(ctx, data, pose, a, time, crowded) {
  const red=!!a.systemId&&data.unit.abilities?.find(s=>s.id===a.systemId)?.type&&["overdrive","overboost"].includes(data.unit.abilities.find(s=>s.id===a.systemId).type);
  const mount = transform(data.unit, { bone: "Body" }, a.angle, pose);
  ctx.save();
  ctx.translate(mount.x, mount.y);
  ctx.rotate(mount.rotation - Math.PI / 2);
  if (!crowded) ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha *= (a.opticalCloaked?.18:1);
  ctx.globalAlpha *= (a.inSpace||data.battleMap?.environment==="space")?.5:.78;

  const pulse = 1 + 0.05 * Math.sin(time * 39) + 0.03 * Math.sin(time * 67);
  for (const nozzle of exhaustMounts(data.unit)) {
    const reversing = Math.cos((a.moveAngle ?? a.angle) - a.angle) < -0.25;
    const length = 17 * pulse * (reversing ? 0.5 : 1) * ((permanentExhaust(data.unit)||a.inSpace||data.battleMap?.environment==="space")&&!a.boosting ? .6 : 1);
    ctx.save();
    ctx.translate(nozzle.y, nozzle.x);
    ctx.scale(1.12*.75*(nozzle.size||1),1.10*1.25*(nozzle.size||1));
    if (crowded) {
      ctx.fillStyle = red?"#ff6476":"#71caff";
      ctx.beginPath();ctx.moveTo(0,-2);ctx.lineTo(-length,0);ctx.lineTo(0,2);ctx.fill();
      ctx.restore();continue;
    }
    const glow = ctx.createRadialGradient(-4, 0, 0, -4, 0, length * 0.55);
    glow.addColorStop(0, red?"rgba(255,60,90,.28)":"rgba(110,220,255,.28)");
    glow.addColorStop(1, "rgba(50,120,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(-length * 2, -length, length * 2, length * 2);
    const jet = ctx.createLinearGradient(0, 0, -length, 0);
    jet.addColorStop(0, "rgba(255,255,255,1)");
    jet.addColorStop(0.2, red?"rgba(255,170,180,.95)":"rgba(170,245,255,.95)");
    jet.addColorStop(0.65, red?"rgba(255,50,70,.55)":"rgba(70,160,255,.55)");
    jet.addColorStop(1, "rgba(40,100,255,0)");
    ctx.fillStyle = jet;
    ctx.beginPath();
    ctx.moveTo(0, -1.7);
    ctx.bezierCurveTo(-length * 0.4, -3.2, -length * 0.8, -1, -length, 0);
    ctx.bezierCurveTo(-length * 0.8, 1, -length * 0.4, 3.2, 0, 1.7);
    ctx.closePath();
    ctx.fill();
    // Nested hot gas streams: white core, colored sheath and gentle lateral turbulence.
    const sway=Math.sin(time*24+nozzle.x*.7)*.35;
    for(const [reach,width,opacity]of [[.86,1.2,.52],[.62,.65,.82]]){
      const tip=length*reach,core=ctx.createLinearGradient(0,0,-tip,0);
      core.addColorStop(0,'rgba(255,255,255,1)');
      core.addColorStop(.35,red?'rgba(255,220,210,.95)':'rgba(220,250,255,.95)');
      core.addColorStop(1,red?'rgba(255,90,100,0)':'rgba(90,190,255,0)');
      ctx.save();ctx.globalAlpha*=opacity;ctx.fillStyle=core;ctx.beginPath();ctx.moveTo(0,-width);
      ctx.bezierCurveTo(-tip*.25,-width*1.3+sway,-tip*.65,-width*.45-sway,-tip,sway*.4);
      ctx.bezierCurveTo(-tip*.65,width*.45-sway,-tip*.25,width*1.3+sway,0,width);ctx.closePath();ctx.fill();ctx.restore();
    }
    // Small pressure knots break up the flat flame without extending its envelope.
    ctx.save();ctx.fillStyle=red?'#ffe0d9':'#e5fcff';ctx.globalAlpha*=.16+.04*Math.sin(time*31);
    for(const fraction of [.25,.48]){ctx.beginPath();ctx.ellipse(-length*fraction,sway*fraction,1.1,.55,0,0,Math.PI*2);ctx.fill();}ctx.restore();
    ctx.restore();
  }
  ctx.restore();
}

export class OverheatSmoke {
  constructor(){this.clear();}
  clear(){this.particles=[];this.emitters=new Map();this.time=null;this.sequence=0;}
  update(data,actors,time){
    if(this.time!==null&&(time<this.time||time-this.time>2))this.clear();
    this.time=time;
    this.particles=this.particles.filter(p=>time-p.birth<p.life);
    const active=new Set();
    for(const a of actors){
      if(!a.overheated||a.attack?.skill||a.hp<=0||a.systemId&&unitData(data,a).unit.abilities?.find(s=>s.id===a.systemId)?.type==="overboost")continue;
      active.add(a.id);
      if(time<(this.emitters.get(a.id)??-Infinity))continue;
      this.emitters.set(a.id,time+.07);
      const model=unitData(data,a),pose=actorLocalPose(model,a,a.renderTime??time);
      const mount=transform(model.unit,{bone:"Body"},a.angle,pose);
      const angle=mount.rotation-Math.PI/2,c=Math.cos(angle),s=Math.sin(angle),scale=2.6*elevationScale(a);
      for(const side of [-5,5]){
        const n=this.sequence++,spread=Math.sin(n*2.399)*.35,speed=48+Math.sin(n*1.7)*8;
        this.particles.push({
          x:a.x+(mount.x-7*c-side*s)*scale,
          y:a.y-(a.elevation||0)+(mount.y-7*s+side*c)*scale,
          vx:-Math.cos(angle+spread)*speed,vy:-Math.sin(angle+spread)*speed,
          submerged:isSubmerged(data.battleMap,a),birth:time,life:.75,radius:4+Math.sin(n*1.3)*.7,
        });
      }
    }
    for(const id of this.emitters.keys())if(!active.has(id))this.emitters.delete(id);
  }
  draw(ctx,time){
    ctx.save();ctx.globalCompositeOperation="source-over";
    for(const p of this.particles){
      const age=Math.max(0,time-p.birth),phase=age/p.life;
      const x=p.x+p.vx*age,y=p.y+p.vy*age,r=p.radius+phase*8;
      const opacity=Math.min(1,phase*12)*(1-phase)*.48*(p.submerged?.64:1);
      const puff=ctx.createRadialGradient(x-r*.25,y-r*.3,r*.1,x,y,r);
      puff.addColorStop(0,`rgba(205,210,214,${opacity})`);
      puff.addColorStop(.65,`rgba(150,158,166,${opacity*.85})`);
      puff.addColorStop(1,"rgba(130,140,150,0)");
      ctx.fillStyle=puff;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
}

export function layerAnimationFrame(layer,actor,time){
 if(layer.frameWhileMoving&&(!actor.moving||actor.hp<=0||actor.inSpace||actor.flying))return 0;
 return layer.frameFps?Math.floor(time*layer.frameFps)%(layer.frames||1):layer.frame||0;
}
