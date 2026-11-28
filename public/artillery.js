// Artillery projectiles use ground coordinates for collision and a separate falling visual.
import {secondarySlots} from './catalog.js';
export function updateArtillery(world,a,data,dt){
 const request=a.input.artillery;
 if(request&&request.nonce!==a.artilleryNonce){
  a.artilleryNonce=request.nonce;
  const w=data.weapons[request.slot],spec=w?.mortar;
  if(spec&&secondarySlots(data,a.kit).includes(request.slot)&&!w.disabled&&!a.stun&&!a.attack&&!a.reload&&!a.artillery&&world.time>=(a.weaponReady[request.slot]||0)&&a.ammo[request.slot]>0&&Math.hypot(request.x-a.x,request.y-a.y)<=spec.range&&request.x>=0&&request.y>=0&&(!world.map||request.x<=world.map.width&&request.y<=world.map.height)){
   a.secondarySlot=request.slot;
   a.artillery={slot:request.slot,x:request.x,y:request.y,startedAt:world.time,next:world.time+(spec.schedule?.[0]?.time||0),until:world.time+spec.channel,remaining:Math.min(spec.count,a.ammo[request.slot]),index:0};
   a.weaponReady[request.slot]=world.time+Math.max(w.tuning.interval,spec.channel);a.secondaryRemaining=a.primaryRemaining=0;a.secondaryPending=false;
   a.spawnProtectedUntil=0;a.charging=false;a.guarding=false;
  }
 }
 if(!a.artillery)return false;
 if(a.stun||a.hp<=0){a.artillery=null;return false;}
 const job=a.artillery,w=data.weapons[job.slot],spec=w.mortar;
 world.moveDisabled(a);a.boosting=a.flying=a.guarding=false;
 a.firePressPending=a.secondaryPending=a.skillPending=a.transformPending=false;
 a.angle=Math.atan2(job.y-a.y,job.x-a.x);
 const clip=spec.animations?.[0]?.clip||w.clip;
 if(a.secondaryClip!==clip||a.secondaryClipStart<job.startedAt){a.secondaryClip=clip;a.secondaryClipStart=job.startedAt;}
 a.secondaryClipUntil=Math.max(job.until,(a.lastShot[job.slot]??-Infinity)+2.12);
 while(job.remaining>0&&world.time+1e-8>=job.next){
  a.secondaryClip=clip;a.secondaryClipStart=world.time;
  world.emit(a,job.slot,true);
  job.index++;job.remaining--;job.next=job.startedAt+(spec.schedule?.[job.index]?.time??Infinity);
 }
 if(world.time>=job.until&&job.remaining<=0)a.artillery=null;
 return true;
}

// Warning radius matches the actual splash radius, including its falloff area.
export function drawArtilleryWarnings(ctx,projectiles,data,team,time,scale=2.6){
 const seen=new Set();
 for(const p of projectiles){
  if(!p.artillery||!p.groundTarget||p.flightRemaining<=0||seen.has(p.id))continue;seen.add(p.id);
  const model=data.roster?.[p.unitId]||data,w=model.weapons[p.slot],payload=w.nativePayload;
  const radius=(payload.ProjectileBlastRange||payload.ProjectileExplosionRange||35)*scale;
  const progress=Math.max(0,Math.min(1,1-p.flightRemaining/(w.mortar.delay||3)));
  ctx.save();ctx.translate(p.groundTarget.x,p.groundTarget.y);ctx.strokeStyle=p.team===team?'#ffce65':'#ff4a52';ctx.fillStyle=ctx.strokeStyle;
  ctx.globalAlpha=.08+.05*Math.sin(time*9)**2;ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=.85;ctx.lineWidth=3;ctx.stroke();ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,radius*.88,-Math.PI/2,-Math.PI/2+progress*Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-12,0);ctx.lineTo(12,0);ctx.moveTo(0,-12);ctx.lineTo(0,12);ctx.stroke();ctx.restore();
 }
}
