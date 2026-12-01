import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {tryClash,CLASH,clashPower} from '../public/melee-clash.js';import {pilotState,receivePilot} from '../public/pilot-sync.js';import {actorLocalPose} from '../public/skeleton.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
function setup(){const world=new World(data,false),a=world.add('a',false,1500,1500),b=world.add('b',false,1570,1500);world.time=10;for(const [actor,angle,team]of [[a,0,0],[b,Math.PI,1]]){actor.team=team;actor.angle=angle;actor.shield=0;actor.spawnProtectedUntil=0;const model=unitData(data,actor);const slot=model.weapons.findIndex(w=>w?.clashFinish&&w.combos?.length&&!w.counter?.active),c=model.weapons[slot].combos[0];assert.ok(slot>=0);actor.slot=actor.primarySlot=actor.input.slot=slot;actor.clip=c.clip;actor.clipStart=world.time-c.hitStart-.02;actor.attack={slot,comboIndex:0,emitted:true,hitIds:[],hitStart:c.hitStart,hitEnd:c.hitEnd,duration:c.animationDuration,endAt:world.time+1};actor.cooldown=2;}return{world,a,b};}
function step(w,seconds){for(let t=0;t<seconds;t+=1/60)w.step(1/60);}
test('opposing active melee enters one clash with no ordinary hit damage',()=>{const {world,a,b}=setup(),hp=[a.hp,b.hp];world.step(1/60);assert.ok(a.clash);assert.equal(a.clash.id,b.clash.id);assert.deepEqual([a.hp,b.hp],hp);assert.equal(a.attack,null);const pose=actorLocalPose(data,a,world.time);assert.ok(Object.values(pose).every(v=>typeof v!=='object'||Object.values(v).every(n=>typeof n!=='number'||Number.isFinite(n))));});
test('holding fire adds one press; release and press advances; movement and switching are locked',()=>{const {world,a,b}=setup();assert.ok(tryClash(world,a,b));const x=a.x,slot=a.slot;for(let n=0;n<20;n++){world.input(a.id,{fire:true,x:1,slot:1});world.step(1/60);}assert.equal(a.clashAcceptedTaps,1);assert.equal(a.x,x);assert.equal(a.slot,slot);const first=a.clash.progress;world.input(a.id,{fire:false});world.input(a.id,{fire:true});world.step(1/60);assert.ok(a.clash.progress>first);});
test('three seconds without winner repels both without damage and prevents immediate reclash',()=>{const {world,a,b}=setup();tryClash(world,a,b);const hp=[a.hp,b.hp];step(world,3.02);assert.equal(a.clash,null);assert.equal(b.clash,null);assert.equal(a.stun,'daze');assert.ok(a.vx<0&&b.vx>0);assert.deepEqual([a.hp,b.hp],hp);assert.ok(a.clashReady>world.time);});
test('winner uses F finisher, damages once and knocks opponent away',()=>{const {world,a,b}=setup();tryClash(world,a,b);const hp=b.hp;for(let n=0;n<18&&a.clash;n++){world.input(a.id,{fire:false});step(world,.09);world.input(a.id,{fire:true});world.step(1/60);}assert.equal(a.clash,null);assert.ok(a.attack.clashFinish);assert.match(a.clip,/Melee_.*F/);step(world,1.5);assert.ok(b.hp<hp);assert.ok(b.x>1570,JSON.stringify({x:b.x,y:b.y,hp:b.hp,vx:b.vx,stun:b.stun,angle:a.angle,attack:a.attack}));const after=b.hp;step(world,.6);assert.equal(b.hp,after);});
test('friendly, tackle, protected, non-overlapping and altitude-separated swings do not clash',()=>{for(const kind of ['team','tackle','protected','height','window']){const {world,a,b}=setup();if(kind==='team')b.team=a.team;if(kind==='tackle')b.attack.skill=true;if(kind==='protected')b.spawnProtectedUntil=20;if(kind==='height')b.elevation=80;if(kind==='window')b.clipStart=world.time+1;assert.equal(tryClash(world,a,b),false,kind);}});
test('higher melee bonus gives greater QTE weight',()=>{const {world,a,b}=setup();const model=unitData(data,b),saved=model.unit.attackBonuses.melee;try{model.unit.attackBonuses.melee=100;const boosted=clashPower(world,b);model.unit.attackBonuses.melee=0;assert.ok(boosted>clashPower(world,b));}finally{model.unit.attackBonuses.melee=saved;}});
test('network clash accepts cumulative presses once and rejects forged movement and attacks',()=>{const {world,a,b}=setup();world.match.phase='active';a.deployedAt=0;const stale=pilotState(a);tryClash(world,a,b);stale.x=100;world.time+=.2;const packet={seq:1,time:world.time,deployedAt:0,state:stale,clash:{id:a.clash.id,presses:2}};assert.ok(receivePilot(world,a.id,packet));world.step(1/60);assert.equal(a.clashAcceptedTaps,2);assert.equal(a.x,a.clash.x);assert.equal(a.attack,null);const progress=a.clash.progress;assert.ok(receivePilot(world,a.id,{...packet,seq:2}));world.step(1/60);assert.equal(a.clash.progress,progress);assert.equal(receivePilot(world,a.id,packet),false);});
test('AI tap cadence is bounded and third party stun releases participants',()=>{const {world,a,b}=setup();tryClash(world,a,b);a.bot=b.bot=true;step(world,.5);assert.equal(CLASH.aiPressesPerSecond,6*.9);assert.equal(a.clashAcceptedTaps,2);assert.equal(b.clashAcceptedTaps,2);a.stun='daze';a.stunUntil=world.time+1;world.step(1/60);assert.equal(a.clash,null);assert.equal(b.clash,null);});

test('two predicted clients share server clash progress, preserve taps across echoes and accept knockback',async()=>{
 const {LocalMotion}=await import('../public/network-motion.js');const {world,a,b}=setup();world.match.phase='active';a.deployedAt=b.deployedAt=0;
 const left=new LocalMotion(data),right=new LocalMotion(data);left.accept(world.snapshot(),'a',0);right.accept(world.snapshot(),'b',0);assert.ok(tryClash(world,a,b));let now=0;
 for(let frame=0;frame<100&&a.clash;frame++){
  now+=20;left.accept(world.snapshot(),'a',now);right.accept(world.snapshot(),'b',now);
  left.input('a',{fire:frame%6===0,aim:0,slot:a.slot},now);right.input('b',{fire:false,aim:Math.PI,slot:b.slot},now);
  assert.ok(receivePilot(world,'a',left.packet('a')));assert.ok(receivePilot(world,'b',right.packet('b')));world.step(.02);
 }
 assert.equal(a.clash,null);assert.ok(a.attack?.clashFinish);left.accept(world.snapshot(),'a',now+1);assert.ok(left.world.actors.get('a').attack.clashFinish);
 for(let frame=0;frame<30;frame++){now+=20;left.accept(world.snapshot(),'a',now);right.accept(world.snapshot(),'b',now);left.input('a',{fire:false,slot:a.slot},now);right.input('b',{fire:false,slot:b.slot},now);receivePilot(world,'a',left.packet('a'));receivePilot(world,'b',right.packet('b'));world.step(.02);}
 assert.ok(b.x>1570,JSON.stringify({x:b.x,vx:b.vx,hp:b.hp,attack:a.attack,time:world.time,clipStart:a.clipStart,right:right.world.actors.get("b").disabledMotion,left:left.world.actors.get("a").attack}));assert.ok(Number.isFinite(a.x+b.x));
});

for(const phase of ['windup','recovery'])test(`opponent in ${phase} can clash with an active strike before damage`,()=>{const {world,a,b}=setup(),hp=[a.hp,b.hp];const c=unitData(data,b).weapons[b.attack.slot].combos[0];b.clipStart=world.time-(phase==='windup'?Math.max(0,c.hitStart-.15):c.hitEnd+.06);world.step(1/60);assert.ok(a.clash);assert.equal(a.clash.id,b.clash.id);assert.deepEqual([a.hp,b.hp],hp);});
test('two windups and already landed attacks do not enter clash',()=>{let {world,a,b}=setup();a.clipStart=b.clipStart=world.time;assert.equal(tryClash(world,a,b),false);({world,a,b}=setup());b.attack.hitIds.push(a.id);assert.equal(tryClash(world,a,b),false);});

test('clash requires opposing facing difference strictly below thirty degrees',()=>{
 for(const [degrees,allowed]of [[0,true],[29,true],[30,false],[31,false],[90,false],[180,false]]){
  const {world,a,b}=setup();b.angle=Math.PI+degrees*Math.PI/180;assert.equal(tryClash(world,a,b),allowed,String(degrees));
 }
});
test('clash uses closer angled spacing and emits one start and draw event',async()=>{
 const {clashContact}=await import('../public/clash-contact.js'),{world,a,b}=setup();
 assert.ok(tryClash(world,a,b));const ca=clashContact(data,a,world.time),cb=clashContact(data,b,world.time);
 assert.ok(Math.abs(a.x+ca.x*.675-b.x-cb.x*.675)<1e-7);assert.ok(Math.abs(a.y+ca.y*.675-a.elevation-b.y-cb.y*.675+b.elevation)<1e-7);
 assert.ok(Math.abs(a.x+a.clash.contactX-b.x-b.clash.contactX)<1e-7);
 assert.equal(tryClash(world,a,b),false);assert.equal(CLASH.pressGain,.085*1.5*1.25);assert.equal(world.events.filter(e=>e.type==='meleeClash').length,1);
 step(world,3.02);assert.equal(a.clash,null);assert.equal(b.clash,null);assert.equal(world.events.filter(e=>e.type==='meleeClashDraw').length,1);
});

test('suppression F hits with 150 percent slot-one damage and 200 percent slot-one DP',()=>{
 const {world,a,b}=setup(),source=unitData(data,a).weapons[a.slot];let actual;
 const damage=world.damage.bind(world);world.damage=(target,owner,weapon,angle)=>{if(owner===a)actual=weapon;return damage(target,owner,weapon,angle);};
 assert.ok(tryClash(world,a,b));for(let i=0;i<18&&a.clash;i++){world.input(a.id,{fire:false});step(world,.09);world.input(a.id,{fire:true});world.step(1/60);}step(world,1.5);
 assert.ok(actual);assert.deepEqual(actual.damageComponents,Object.fromEntries(Object.entries(source.damageComponents).map(([k,v])=>[k,v*1.5])));
 assert.equal(actual.nativePayload.DpDamage,(source.nativePayload?.DpDamage??source.combos[0].dpDamage)*2);
});

function winNow(){const x=setup();tryClash(x.world,x.a,x.b);x.a.clash.progress=.99;x.a.clashTapCount=1;x.world.step(1/60);assert.ok(x.a.attack?.clashFinish);return x;}
test('F windup unlocks translation and boost, retains swing and emits a brief success flash',async()=>{
 const {world,a}=winNow(),start={x:a.x,y:a.y},slot=a.slot;
 world.input(a.id,{x:1,y:1,boost:true,fire:true,secondary:true,slot:1});world.step(1/60);
 assert.ok(Math.hypot(a.x-start.x,a.y-start.y)>0);assert.ok(a.boosting);assert.ok(a.attack?.clashFinish);assert.equal(a.slot,slot);
 const event=world.events.find(e=>e.type==='meleeClashWin'),{eventEffects}=await import('../public/effects.js');assert.equal(event.actor,a.id);assert.deepEqual(eventEffects(data,event),['MeleeClash_SuccessFlash']);
});
test('finished AI remains down for the full recovery window instead of a short daze',()=>{
 const {world,a,b}=winNow();b.bot=true;const hp=b.hp;
 for(let i=0;i<120&&b.hp===hp;i++)world.step(1/60);
 assert.ok(b.hp<hp);assert.equal(b.stun,'down');const until=b.stunUntil;assert.ok(until-world.time>=2);
 step(world,.75);assert.equal(b.stun,'down');assert.equal(b.attack,null);assert.equal(b.boosting,false);assert.equal(b.stunUntil,until);
});
test('lethal F preserves death animation and drives the wreck with knockback',async()=>{
 const {world,a,b}=winNow(),original=world.damage.bind(world);b.hp=1;
 world.damage=(target,owner,w,angle)=>original(target,owner,owner===a?{...w,damageComponents:{melee:100}}:w,angle);
 for(let i=0;i<120&&b.hp>0;i++)world.step(1/60);
 assert.ok(b.hp<=0);assert.equal(b.clip,'Common_Dead');assert.ok(b.awaitingSortie);assert.ok(Math.hypot(b.vx,b.vy)>300);
 const before={x:b.x,y:b.y};world.step(1/60);assert.ok(Math.hypot(b.x-before.x,b.y-before.y)>0);
 const {LocalMotion}=await import('../public/network-motion.js');world.match.phase='active';b.deployedAt=0;
 const local=new LocalMotion(data);local.accept(world.snapshot(),b.id,0);const packet=local.packet(b.id);assert.ok(packet);assert.equal(packet.disabled.kind,'dead');assert.ok(receivePilot(world,b.id,packet));
});

test('suppression victory starts weapon recovery immediately and finishing animation does not restart it',()=>{const {world,a}=winNow(),weapon=unitData(data,a).weapons[a.slot],interval=weapon.duel?.postFireActionInterval??weapon.recovery??1,ready=a.weaponReady[a.slot];assert.ok(Math.abs(ready-world.time-interval)<1e-6);const end=a.attack.endAt;step(world,.2);assert.equal(a.weaponReady[a.slot],ready);assert.ok(a.cooldown<interval);step(world,Math.max(0,end-world.time)+.1);assert.equal(a.attack,null);assert.equal(a.weaponReady[a.slot],ready);assert.ok(Math.abs(a.cooldown-Math.max(0,ready-world.time))<1e-6);});
