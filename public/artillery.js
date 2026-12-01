import {secondaryFireBlocked} from './weapon-state.js';
import {splashRadii} from './splash.js';
// Artillery projectiles use ground coordinates for collision and a separate falling visual.
import {mainSlots,secondarySlots,unitData} from './catalog.js';
export function updateArtillery(world,a,data,dt){
 if(world.map?.environment==='space'){a.artillery=null;return false;}
 const request=a.input.artillery;
 if(request&&request.nonce!==a.artilleryNonce){

  const w=data.weapons[request.slot],spec=w?.mortar;
  const primary=mainSlots(data,a.kit).includes(request.slot)&&a.slot===request.slot;
  if(spec&&(primary||!secondaryFireBlocked(data,a,w))&&(primary||secondarySlots(data,a.kit).includes(request.slot))&&!w.disabled&&!a.stun&&!a.attack&&!a.reload&&(!primary||world.time>=(a.switchUntil||0))&&!a.artillery&&world.time>=(a.weaponReady[request.slot]||0)&&a.ammo[request.slot]>0&&Math.hypot(request.x-a.x,request.y-a.y)<=spec.range&&request.x>=0&&request.y>=0&&(!world.map||request.x<=world.map.width&&request.y<=world.map.height)){
   a.artilleryNonce=request.nonce;
   if(!primary)a.secondarySlot=request.slot;
   a.artillery={primary,slot:request.slot,x:request.x,y:request.y,startedAt:world.time,next:world.time+(spec.schedule?.[0]?.time||0),until:world.time+spec.channel,remaining:Math.min(spec.count,a.ammo[request.slot]),index:0};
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
 const clip=spec.animations?.[0]?.clip||w.clip||'Common_Idle';
 if(job.primary){a.clip=clip;a.clipStart=job.startedAt;a.animationEnd=job.until;a.clipOnce=true;}
 if(a.secondaryClip!==clip||a.secondaryClipStart<job.startedAt){a.secondaryClip=clip;a.secondaryClipStart=job.startedAt;}
 a.secondaryClipUntil=Math.max(job.until,(a.lastShot[job.slot]??-Infinity)+(w.shotHold??2)+.12);
 while(job.remaining>0&&world.time+1e-8>=job.next){
  a.secondaryClip=clip;a.secondaryClipStart=world.time;
  world.emit(a,job.slot,!job.primary);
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
  const model=unitData(data,p),w=model.weapons[p.slot];
  const radius=splashRadii(w,scale).outer;
  const progress=Math.max(0,Math.min(1,1-p.flightRemaining/(w.mortar.delay||3)));
  ctx.save();ctx.translate(p.groundTarget.x,p.groundTarget.y);ctx.strokeStyle=p.team===team?'#c9b780':'#d97875';ctx.fillStyle=ctx.strokeStyle;
  ctx.globalAlpha=.035+.015*Math.sin(time*3)**2;ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=.5;ctx.lineWidth=2;ctx.stroke();ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,radius*.88,-Math.PI/2,-Math.PI/2+progress*Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-12,0);ctx.lineTo(12,0);ctx.moveTo(0,-12);ctx.lineTo(0,12);ctx.stroke();ctx.restore();
 }
}
