import {clashContact} from './clash-contact.js';
import {unitData} from './catalog.js';
import {activeMeleeCombo} from './weapon-state.js';
import {systemAttackBonus} from './unit-abilities.js';
export const CLASH={seconds:3,spacing:.675,poseAngle:Math.PI/10,pressGain:.1275*1.25,maxPressesPerSecond:12,aiPressesPerSecond:5.4,knockback:315,cooldown:1.5,anticipation:.22,recoveryGrace:.12,facingTolerance:Math.PI/6};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
function eligible(world,a){
 const d=unitData(world.data,a),w=d.weapons[a.attack?.slot],c=activeMeleeCombo(d,a),age=world.time-a.clipStart;
 return a.hp>0&&!a.stun&&!a.clash&&!a.entryActive&&!d.unit.vehicleController&&world.time>=(a.clashReady||0)&&world.time>=(a.spawnProtectedUntil||0)&&a.attack&&!a.attack.skill&&!a.attack.counter&&!a.attack.clashFinish&&!w?.actionWeapon&&!w?.projectile?.tether&&w?.clashFinish&&c&&age>=Math.max(0,c.hitStart-CLASH.anticipation)&&age<c.hitEnd+CLASH.recoveryGrace;
}
function striking(world,a){const c=activeMeleeCombo(unitData(world.data,a),a),age=world.time-a.clipStart;return c&&age>=(a.attack.hitStart??c.hitStart)&&age<(a.attack.hitEnd??c.hitEnd);}
export function tryClash(world,a,b){
 if(world.localPilotId||!world.enemy(a,b)||!eligible(world,a)||!eligible(world,b)||Math.abs((a.elevation||0)-(b.elevation||0))>24)return false;
 if((!striking(world,a)&&!striking(world,b))||a.attack.hitIds?.includes(b.id)||b.attack.hitIds?.includes(a.id))return false;
 if(Math.abs(wrap(a.angle-b.angle+Math.PI))>=CLASH.facingTolerance-1e-10)return false;
 const d=unitData(world.data,b),w=d.weapons[b.attack.slot],reach=((w.tuning?.range||140)*1.35+32)*.9;
 if(Math.hypot(a.x-b.x,a.y-b.y)>reach||Math.abs(wrap(Math.atan2(a.y-b.y,a.x-b.x)-b.angle))>1.2)return false;
 const center={x:(a.x+b.x)/2,y:(a.y+b.y)/2-((a.elevation||0)+(b.elevation||0))/2},facing=Math.atan2(b.y-a.y,b.x-a.x);
 const id=`${a.id}:${b.id}:${++world.serial}`,until=world.time+CLASH.seconds;
 for(const [actor,other,side]of [[a,b,1],[b,a,-1]]){
  const attack=structuredClone(actor.attack),clipStart=actor.clipStart;
  const sample=world.time-clipStart;
  actor.clash={id,other:other.id,side,startedAt:world.time,until,progress:0,attack,contactX:(other.x-actor.x)/2,contactY:(other.y-actor.y)/2,contactZ:((other.elevation||0)-(actor.elevation||0))/2,clip:actor.clip,clipStart,sample,x:actor.x,y:actor.y,angle:facing+(side===1?-CLASH.poseAngle:Math.PI+CLASH.poseAngle)};
  const held=actor.input?.fire;world.freezeMotion(actor,false);actor.input.fire=held;
  actor.angle=actor.clash.angle;actor.attack=null;actor.counterStance=null;actor.guarding=false;actor.charging=false;actor.artillery=null;actor.secondaryCharging=false;actor.secondaryClipUntil=0;actor.switchUntil=0;actor.reload=actor.secondaryReload=0;actor.clashTapCount=0;actor.clashUsedTaps=0;actor.clashAcceptedTaps=0;actor.counterRevision=(actor.counterRevision||0)+1;
 }
 const contacts=[];
 for(const actor of [a,b]){
  const contact=clashContact(world.data,actor,world.time);
  actor.x=center.x-contact.x*CLASH.spacing;actor.y=center.y-contact.y*CLASH.spacing+(actor.elevation||0);
  contacts.push(contact.ends?.map(p=>({x:actor.x+p.x,y:actor.y+p.y-(actor.elevation||0)})));
  Object.assign(actor.clash,{x:actor.x,y:actor.y,contactX:contact.x,contactY:contact.y,contactZ:0});
 }
 // Keep sparks at the blade crossing after bringing both bodies closer.
 let crossing=center;
 if(contacts.every(Boolean)){
  const [[p,q],[r,s]]=contacts,u={x:q.x-p.x,y:q.y-p.y},v={x:s.x-r.x,y:s.y-r.y},den=u.x*v.y-u.y*v.x;
  if(Math.abs(den)>1e-6){const t=((r.x-p.x)*v.y-(r.y-p.y)*v.x)/den,h=((r.x-p.x)*u.y-(r.y-p.y)*u.x)/den;
   if(t>=0&&t<=1&&h>=0&&h<=1)crossing={x:p.x+t*u.x,y:p.y+t*u.y};}
 }
 for(const actor of [a,b])Object.assign(actor.clash,{contactX:crossing.x-actor.x,contactY:crossing.y-actor.y+(actor.elevation||0)});
 world.event('meleeClash' ,{actor:a.id,target:b.id,x:(a.x+b.x)/2,y:(a.y+b.y)/2});return true;
}
export function clashPower(world,a){const d=unitData(world.data,a);return Math.max(.1,1+((d.unit.attackBonuses?.melee||0)+systemAttackBonus(d.unit,a,'melee'))/100);}
export function repel(world,a,angle,seconds=.6,finisher=false){
 if(a.hp>0){
  world.freezeMotion(a,false);a.attack=null;
  a.stun=finisher?'down':'daze';
  const duration=finisher?(unitData(world.data,a).unit.duel?.staggerDuration??2)+.25:seconds;
  a.stunUntil=Math.max(a.stunUntil||0,world.time+duration);
  a.clip=finisher?'Common_Stagger':'Common_Daze';a.clipStart=world.time;a.clipOnce=true;
 }
 a.disabledMotion={x:Math.cos(angle)*CLASH.knockback,y:Math.sin(angle)*CLASH.knockback};a.vx=a.moveVX=a.disabledMotion.x;a.vy=a.moveVY=a.disabledMotion.y;
 a.counterRevision=(a.counterRevision||0)+1;
}
function release(world,a){a.clash=null;a.clashReady=world.time+CLASH.cooldown;a.firePressPending=false;a.meleeBuffered=false;a.input.fire=false;a.counterRevision=(a.counterRevision||0)+1;}
function resolve(world,a,b,winner){
 const ca=a.clash,cb=b?.clash;release(world,a);if(b)release(world,b);
 if(!b)return;
 if(!winner){repel(world,a,ca.angle+Math.PI);repel(world,b,cb.angle+Math.PI);world.event('meleeClashDraw',{actor:a.id,target:b.id,x:(a.x+b.x)/2,y:(a.y+b.y)/2});return;}
 const loser=winner===a?b:a,c=winner===a?ca:cb,model=unitData(world.data,winner),stage=model.weapons[c.attack.slot].clashFinish;
 winner.slot=c.attack.slot;winner.angle=c.angle;winner.clip=stage.clip;winner.clipStart=world.time;winner.clipOnce=true;winner.animationEnd=world.time+stage.animationDuration;winner.cooldown=model.weapons[winner.slot].duel?.postFireActionInterval??model.weapons[winner.slot].recovery??1;winner.weaponReady[winner.slot]=world.time+winner.cooldown;
 winner.attack={slot:winner.slot,clashFinish:true,counterTarget:loser.id,comboIndex:0,emitted:true,angle:winner.angle,hitAt:world.time+stage.hitStart,endAt:winner.animationEnd,duration:stage.animationDuration,hitStart:stage.hitStart,hitEnd:stage.hitEnd,lungeEnd:0,lungeDistance:0,hitIds:[]};
 world.freezeMotion(loser,false);loser.stun='daze';loser.stunUntil=winner.animationEnd+.3;loser.clip='Common_Daze';loser.clipStart=world.time;loser.clipOnce=true;
 world.event('meleeClashWin',{actor:winner.id,unitId:winner.unitId,slot:winner.slot,target:loser.id,x:winner.x,y:winner.y});
}
export function updateClashes(world){
 if(world.localPilotId)return;
 const seen=new Set();
 for(const a of world.actors.values()){
  const c=a.clash;if(!c||seen.has(c.id))continue;seen.add(c.id);const b=world.actors.get(c.other);
  if(!b||b.clash?.id!==c.id){release(world,a);continue;}
  if(a.hp<=0||b.hp<=0||a.stun||b.stun||a.awaitingSortie||b.awaitingSortie){release(world,a);release(world,b);continue;}
  let delta=0;
  for(const actor of [a,b]){
   const elapsed=Math.max(0,Math.min(CLASH.seconds,world.time-c.startedAt));
   if(actor.bot)actor.clashTapCount=Math.floor(elapsed*CLASH.aiPressesPerSecond);
   const taps=Math.max(0,(actor.clashTapCount||0)-(actor.clashUsedTaps||0));actor.clashUsedTaps=actor.clashTapCount||0;
   const budget=Math.max(0,Math.floor(elapsed*CLASH.maxPressesPerSecond)+1-(actor.clashAcceptedTaps||0)),accepted=Math.min(taps,budget);actor.clashAcceptedTaps=(actor.clashAcceptedTaps||0)+accepted;
   delta+=accepted*CLASH.pressGain*clashPower(world,actor)*actor.clash.side;
  }
  const progress=Math.max(-1,Math.min(1,c.progress+delta));a.clash={...a.clash,progress};b.clash={...b.clash,progress};
  if(Math.abs(progress)>=1)resolve(world,a,b,progress*a.clash.side>0?a:b);
  else if(world.time>=c.until)resolve(world,a,b,null);
 }
}
