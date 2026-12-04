import {unitData} from './catalog.js';
import {advanceHeight} from './water-map.js';
import { presentEntry } from "./entry-animation.js";
import { pilotState, PILOT_EVENTS, disabledMotionState } from "./pilot-sync.js";
import { muzzlePosition } from "./skeleton.js";
import { World, wrap } from "./simulation.js";

// A monotonic render timeline: arrivals add samples, never restart interpolation.
export class SnapshotTimeline {
  samples = [];
  segment = null;
  clock = null;
  lastNow = null;
  jitter = 0;
  delay = .07;
  reset() { this.segment=null; this.jitter = 0; this.delay = .07; this.samples = []; this.clock = this.lastNow = null; this.sceneEpoch=null; }
  push(state, now) {
    const last = this.samples.at(-1);
    if (last && state.time < last.state.time) this.reset();
    if (this.samples.at(-1)?.state.time === state.time) return;
    if (last && state.time > last.state.time) {
      const variation = Math.abs((now - last.now) / 1000 - (state.time - last.state.time));
      this.jitter += (Math.min(.25, variation) - this.jitter) * .15;
      this.delay = Math.min(.20, .07 + 2 * this.jitter);
    }
    this.sceneEpoch ??= {time:state.time,now};
    this.samples.push({ state, now });
    if (this.samples.length > 40) this.samples.shift();
  }
  presentationTime(now){
    const last=this.samples.at(-1);
    return last?Math.min(last.state.time+1,this.sceneEpoch.time+Math.max(0,now-this.sceneEpoch.now)/1000):0;
  }
  // Reused presentation objects are transient; authoritative samples stay immutable.
  sample(now, reuse=false) {
    const latest = this.samples.at(-1);
    if (!latest) return null;
    const target = latest.state.time + Math.min(.1, Math.max(0, (now-latest.now)/1000)) - this.delay;
    if (this.clock === null || target - this.clock > .4) this.clock = target;
    else {
      const dt = Math.max(0, Math.min(.1, (now-this.lastNow)/1000));
      this.clock += dt * Math.max(.8, Math.min(1.2, 1 + (target-this.clock)*4));
      this.clock = Math.min(this.clock, latest.state.time + .05);
    }
    this.lastNow = now;
    const time = this.clock;
    let left = this.samples[0].state, right = left;
    for (const entry of this.samples) {
      if (entry.state.time <= time) left = entry.state;
      right = entry.state;
      if (right.time >= time) break;
    }
    const fraction = Math.max(0, Math.min(1, (time-left.time)/Math.max(.00001,right.time-left.time)));
    if (this.segment?.left !== left || this.segment.right !== right) {
      this.segment = {left, right, rows: interpolationRows(left, right)};
    }
    const actors=this.segment.rows.map(row=>{
      const {start,end}=row,source=start&&fraction<1?start:end;
      let actor;
      if(reuse){
        if(row.source!==source){
          row.source=source;row.view={...source};
          if(row.turrets)row.turretView=Object.fromEntries(row.turrets.map(t=>[t.key,0]));
        }
        actor=row.view;
      }else actor={...source};
      if(row.extrapolate){
        const age=end.stun?0:Math.max(0,Math.min(.05,time-right.time));
        actor.x=end.x+(end.vx||0)*age;actor.y=end.y+(end.vy||0)*age;
      }else if(start){
        actor.x=start.x+row.dx*fraction;actor.y=start.y+row.dy*fraction;
        actor.angle=start.angle+row.angle*fraction;
        actor.moveAngle=(start.moveAngle||0)+row.movement*fraction;
        actor.elevation=(start.elevation||0)+row.height*fraction;
        actor.boostAge=start.boosting&&end.boosting?(start.boostAge||0)+((end.boostAge||0)-(start.boostAge||0))*fraction:source.boostAge;
        actor.turretAngles=undefined;
        if(row.turrets){
          const angles=reuse?row.turretView:Object.fromEntries(row.turrets.map(t=>[t.key,0]));
          for(const turret of row.turrets)angles[turret.key]=turret.initial+turret.delta*fraction;
          actor.turretAngles=angles;
        }
      }
      return actor;
    });
    return {actors,time};
  }
}

// Snapshot data is immutable. At 120 Hz the same 20 Hz packet pair can be
// presented several times, with a different fraction on each frame.
function interpolationRows(left, right) {
  const previous = new Map(left.actors.map(a => [a.id, a]));
  return right.actors.map(end => {
    const start = previous.get(end.id);
    if (!start || end.hp <= 0 || start.hp <= 0 || end.unitId !== start.unitId ||
        Math.hypot(end.x-start.x, end.y-start.y) > 300) return {end};
    if (left === right) return {end, extrapolate:true};
    const turrets = end.turretAngles && Object.entries(end.turretAngles).map(([key,value]) => {
      const initial = start.turretAngles?.[key] ?? value;
      return {key, initial, delta:wrap(value-initial)};
    });
    return {start,end,turrets,dx:end.x-start.x,dy:end.y-start.y,angle:wrap(end.angle-start.angle),
      movement:wrap((end.moveAngle||0)-(start.moveAngle||0)),height:(end.elevation||0)-(start.elevation||0)};
  });
}

// The pilot owns movement and weapon actions. Server snapshots only refresh
// shared outcomes; echoed movement never rewinds a live local pilot.
export class LocalMotion {
 constructor(data){this.data=data;this.reset();}
 reset(){this.world=null;this.seq=0;this.lastSend=null;this.author=null;this.shots=[];this.events=[];this.contacts=[];this.feedback=[];this.seenShots=new Set();this.epoch=0;}
 accept(state,id,now){
  const a=state.actors.find(a=>a.id===id);if(!a)return;
  this.seq=Math.max(this.seq,a.pilotSeq||0);
  const old=this.world?.actors.get(id);
  const reset=!old||a.deployedAt!==this.author?.deployedAt||a.unitId!==old.unitId||a.awaitingSortie||(a.entryActive&&a.entryAnimationStart!==old?.entryAnimationStart)||state.match.ended||state.match.phase&&state.match.phase!=='active';
  if(!this.world){
   this.world=new World(this.data,false,this.data.battleMap);this.world.localPilotId=id;
   this.world.muzzle=(actor,slot)=>muzzlePosition(this.data,actor,slot,this.world.time,2.6);
   const emit=this.world.emit.bind(this.world);
   this.world.emit=(...args)=>{const before=this.world.projectiles.length;emit(...args);for(let i=before;i<this.world.projectiles.length;i++){const p=this.world.projectiles[i];if(!p.clientShotId){p.clientShotId=`${id}:${this.epoch}:${++this.seq}`;p.id=`local:${p.clientShotId}`;this.shots.push(structuredClone(p));}}};
   const event=this.world.event.bind(this.world);
   this.world.event=(type,extra)=>{event(type,extra);if(PILOT_EVENTS.has(type)){const e={...this.world.events.at(-1),clientEventId:`${id}:${this.epoch}:${++this.seq}`};this.events.push(e);this.feedback.push({...e,id:e.clientEventId});}};
   this.world.damageBuilding=()=>{};
   this.world.damage=(target,owner,weapon,angle)=>{if(owner.attack?.skill)this.contacts.push({id:target.id,angle});};
  }
  if(reset){
   this.epoch++;this.world.time=state.time;this.world.actors=new Map([[id,structuredClone(a)]]);
   this.world.actors.get(id).input={x:0,y:0,aim:a.angle,slot:a.slot};
   this.world.clearProjectiles();this.shots=[];this.events=[];this.feedback=[];this.contacts=[];this.seenShots.clear();this.lastSend=now;
  }else{
   if(old.entryActive&&!a.entryActive)this.settleEntry(id,now,state.time);
   const pendingEvasion=(old.evasionSerial||0)>(a.evasionSerial||0)&&this.world.time-(old.evasionStartedAt??-Infinity)<.75&&a.hp>0;
   const disabled=a.hp<=0||!!a.stun&&!pendingEvasion,wasDisabled=old.hp<=0||!!old.stun;
   const own=disabled?disabledMotionState(old):pilotState(old),input=old.input;
   own.en=Math.min(unitData(this.world.data,old).unit.stats.en,(own.en??old.en)+Math.max(0,(a.hqEnergyGranted||0)-(old.hqEnergySeen||0)));own.hqEnergySeen=a.hqEnergyGranted||0;
   own.en=Math.max(0,(own.en??old.en)-Math.max(0,(a.psEnergySpent||0)-(old.psEnergySeen||0)));own.psEnergySeen=a.psEnergySpent||0;if(a.cloakBrokenAt>=(old.cloakStartedAt??Infinity))own.opticalCloaked=false;
   const oldClash=old.clash,oldClashTaps=old.clashTapCount||0;
   const oldClip=old.clip,oldClipStart=old.clipStart;
   if(disabled)own.disabledMotion=(a.counterRevision||0)!==(this.author?.counterRevision||0)&&a.disabledMotion?structuredClone(a.disabledMotion):wasDisabled?structuredClone(old.disabledMotion):{x:old.vx||0,y:old.vy||0};
   // Preserve local action edge state along with pilot-owned fields.
   for(const k of ['evasionPending','lastBoostTap','shipAimPending','secondarySwitchPending','transformPending','firePressPending','flightPending','reloadPending','secondaryHeld','secondaryPending','skillPending','meleeBuffered','chargeReleasePending'])own[k]=old[k];
   if(a.entryActive){for(const k of ['entryActive','entryStartedAt','entryLandedAt','entryOffsetX','entryOffsetY'])own[k]=old[k];}
   if((a.counterRevision||0)!==(this.author?.counterRevision||0)){
     const offset=this.world.time-state.time,server=pilotState(a,offset);
     for(const key of ['counterStance','attack','clip','clipStart','clipOnce','animationEnd','comboIndex','cooldown','weaponReady','angle'])own[key]=server[key];
     own.firePressPending=false;own.meleeBuffered=false;
   }
   const protection=old.spawnProtectedUntil===0?0:a.spawnProtectedUntil;
   Object.assign(old,structuredClone(a),own,{input,spawnProtectedUntil:protection});
   if(a.clash){Object.assign(old,pilotState(a,this.world.time-state.time));old.clash=structuredClone(a.clash);old.clashTapCount=oldClash?.id===a.clash.id?oldClashTaps:0;this.shots=[];this.events=[];this.contacts=[];}

   if(a.systemForcedEndAt!=null&&a.systemForcedEndAt+this.world.time-state.time>=(own.systemStartedAt||0)){old.systemId=null;old.systemCharge=0;}
   if(a.burnUntil)old.burnUntil=a.burnUntil+this.world.time-state.time;
   if(disabled){old.clip=a.clip;if(this.author?.clipStart===a.clipStart&&oldClip===a.clip)old.clipStart=oldClipStart;else old.clipStart=this.world.time;old.attack=null;old.charging=false;old.missileLockProgress=0;this.world.freezeMotion(old);if(wasDisabled)old.input=input;this.shots=[];this.events=[];this.contacts=[];}
   if(a.stun&&!pendingEvasion)old.stunUntil=a.stunUntil+this.world.time-state.time;
   if(pendingEvasion){old.stun=null;old.stunUntil=0;old.dp=0;}
  }
  this.world.match=structuredClone(state.match);this.world.points=[];
  this.world.predictionTargets=new Map(state.actors.filter(b=>b.id!==id).map(b=>[b.id,b]));
  const hp=new Map((state.buildings||[]).map(b=>[b.id,b.hp]));for(const b of this.world.map?.obstacles||[])if(hp.has(b.id))b.hp=hp.get(b.id);
  for(const p of state.projectiles||[])if(p.clientShotId)this.seenShots.add(p.clientShotId);
  if(this.seenShots.size>512)this.seenShots=new Set([...this.seenShots].slice(-256));
  this.world.retainProjectiles(p=>!this.seenShots.has(p.clientShotId));
  this.author=a;this.authorTime=state.time;this.received=now;
 }
 settleEntry(id,now,time){
  const a=this.world?.actors.get(id);
  if(!a?.entryActive||this.world.match.phase!=="active"||a.hp<=0||a.stun)return a;
  const clock=time??this.authorTime+Math.max(0,now-this.received)/1000;
  const shown=presentEntry(a,clock);
  if(!shown.entryActive){
   Object.assign(a,shown,{entryStartedAt:null,spawnProtectedUntil:clock+3});
   this.world.time=Math.max(this.world.time,clock);this.lastSend=now;
  }
  return a;
 }
 input(id,input,now){
  this.settleEntry(id,now);
  const dt=this.lastSend==null?0:Math.max(0,Math.min(.15,(now-this.lastSend)/1000));this.lastSend=now;
  if(!this.world||now-this.received>1000||this.author.awaitingSortie||this.world.actors.get(id)?.entryActive||this.world.match.ended||this.world.match.phase&&this.world.match.phase!=="active")return ++this.seq;
  const actor=this.world.actors.get(id);
  if(actor.hp<=0){this.world.time+=dt;this.world.moveDisabled(actor,dt);advanceHeight(this.world.map,actor,dt);return ++this.seq;}
  this.world.input(id,input);
  let left=dt;while(left>1e-6){const step=Math.min(1/60,left);this.world.step(step);left-=step;}
  this.world.events=[];
  this.world.retainProjectiles(p=>this.world.time-p.t<.4&&!this.seenShots.has(p.clientShotId));
  return ++this.seq;
 }
 packet(id){
  const a=this.world?.actors.get(id);if(!a||a.entryActive||(a.awaitingSortie&&(a.hp>0||a.exploded)))return undefined;
  if(a.hp<=0||a.stun){
   this.shots=[];this.events=[];this.contacts=[];
   return {seq:++this.seq,time:this.world.time,deployedAt:a.deployedAt,counterRevision:a.counterRevision||0,disabled:{kind:a.hp<=0?'dead':'stun',clipStart:this.author.clipStart,stunUntil:this.author.stunUntil},state:disabledMotionState(a)};
  }
  const result={seq:++this.seq,time:this.world.time,deployedAt:a.deployedAt,counterRevision:a.counterRevision||0,clash:a.clash?{id:a.clash.id,presses:a.clashTapCount||0}:null,state:pilotState(a),shots:this.shots,events:this.events,contacts:this.contacts};
  this.shots=[];this.events=[];this.contacts=[];return result;
 }
 drainFeedback(){const events=this.feedback;this.feedback=[];return events;}
 render(author,now,presentationTime){
  const a=this.settleEntry(author.id,now,presentationTime)||this.world?.actors.get(author.id);
  if(a?.entryActive)return presentEntry(a,presentationTime??this.authorTime+Math.max(0,now-this.received)/1000);
  if(!a||author.awaitingSortie)return author;
  if(author.hp<=0||author.stun&&!((a.evasionSerial||0)>(author.evasionSerial||0)&&this.world.time-(a.evasionStartedAt??-Infinity)<.75))return {...author,...disabledMotionState(a),clip:a.clip,clipStart:a.clipStart,renderTime:this.world.time};
  return {...author,...pilotState(a),...(author.stun&&a.stun==null?{stun:null,stunUntil:0,dp:a.dp}:{}),entryActive:a.entryActive,entryStartedAt:a.entryStartedAt,entryLandedAt:a.entryLandedAt,entryOffsetX:a.entryOffsetX,entryOffsetY:a.entryOffsetY,spawnProtectedUntil:a.spawnProtectedUntil,renderTime:this.world.time};
 }
}
