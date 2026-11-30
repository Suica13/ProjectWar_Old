import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {SnapshotTimeline,LocalMotion} from '../public/network-motion.js';
import {World} from '../public/simulation.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('jittered 30 Hz snapshots produce monotonic continuous 120 Hz boosted motion',()=>{
 const timeline=new SnapshotTimeline();let seq=0,last=-Infinity,lastTime=-Infinity,maxStep=0;
 for(let now=0;now<2000;now+=1000/120){
  while(seq*1000/30+[0,12,3,20,8][seq%5]<=now){
   const time=seq/30;timeline.push({time,actors:[{id:'b',hp:100,unitId:'MS_09',x:time*520,y:0,angle:0,vx:520,vy:0}]},now);seq++;
  }
  const frame=timeline.sample(now);if(!frame)continue;
  const x=frame.actors[0].x;assert.ok(x>=last-1e-7,`${x} < ${last}`);assert.ok(frame.time>=lastTime);
  if(Number.isFinite(last))maxStep=Math.max(maxStep,x-last);
  last=x;lastTime=frame.time;
 }
 assert.ok(maxStep<8,`largest 120 Hz movement: ${maxStep}`);
 const held=timeline.sample(5000);const stopped=timeline.sample(6000);assert.equal(stopped.actors[0].x,held.actors[0].x);
});

test('local pilot owns motion and lock: server echoes never rewind it',()=>{
 const w=new World(data,false),a=w.add('a',false,1600,1600),b=w.add('b',false,1600,2000);a.team=0;b.team=1;w.equip(a,{unit:'RGM_79_G',kit:'missile_launcher'});a.angle=0;
 const local=new LocalMotion({...data,battleMap:null});local.accept(w.snapshot(),'a',0);
 let lastX=a.x,lastAngle=0;
 for(let frame=1;frame<=60;frame++){
  const now=frame*1000/120;
  if(frame%6===0)local.accept(w.snapshot(),'a',now); // Deliberately stale echoed pose.
  local.input('a',{x:1,y:0,aim:0,slot:a.slot,boost:true,lock:'b',aimZoom:.5},now);
  const shown=local.render(a,now);assert.ok(shown.x>lastX);assert.ok(shown.angle>=lastAngle);lastX=shown.x;lastAngle=shown.angle;
  assert.equal(shown.lock,'b');assert.equal(shown.missileLockTarget,'b');assert.ok(shown.missileLockProgress>0);
 }
 assert.ok(lastX>a.x+50);assert.equal(a.angle,0);assert.equal(a.x,1600);
 a.hp-=200;local.accept(w.snapshot(),'a',510);assert.equal(local.render(a,510).hp,a.hp);assert.equal(local.render(a,510).x,lastX);
 a.stun='daze';a.stunUntil=2;local.accept(w.snapshot(),'a',520);assert.equal(local.render(a,520).x,lastX);assert.equal(local.render(a,520).stun,'daze');
 const stopped=local.render(a,520).x;local.input('a',{x:1,y:0},2000);assert.equal(local.render(a,2000).x,stopped,'connection timeout stops local control');
});

test('local fire, reload and guard are immediate; uploaded shots and events are consumed once',async()=>{
 const {receivePilot}=await import('../public/pilot-sync.js');
 const w=new World(data,false),a=w.add('a',false,1600,1600);w.equip(a,{unit:'RGM_79',kit:'machine_gun'});a.elevation=0;
 const local=new LocalMotion({...data,battleMap:null});local.accept(w.snapshot(),'a',0);const ammo=a.ammo[a.slot];
 for(let i=1;i<=30;i++)local.input('a',{x:0,y:0,aim:0,slot:a.slot,fire:true},i*1000/120);
 const shown=local.render(a,250);assert.ok(shown.ammo[a.slot]<ammo);assert.equal(a.ammo[a.slot],ammo);
 const packet=local.packet('a');assert.ok(packet.shots.length);assert.ok(packet.events.some(e=>e.type==='fire'));
 assert.ok(receivePilot(w,'a',packet));const count=w.projectiles.length;assert.equal(receivePilot(w,'a',packet),false);assert.equal(w.projectiles.length,count);
 assert.equal(local.packet('a').shots.length,0);assert.equal(a.ammo[a.slot],shown.ammo[a.slot]);
 const x=a.x;w.input('a',{x:1,y:0,slot:a.slot,fire:true});w.step(1/60);assert.equal(a.x,x,'server does not integrate client movement again');assert.equal(a.ammo[a.slot],shown.ammo[a.slot],'server does not fire a second copy');
 local.input('a',{x:0,y:0,aim:0,slot:a.slot,reload:true},260);assert.ok(local.render(a,260).reload>0);
});

test('uploaded melee preserves the server hit ledger and cannot undo damage or revive a dead pilot',async()=>{
 const {receivePilot,pilotState}=await import('../public/pilot-sync.js');
 const w=new World(data,false),a=w.add('a',false,1600,1600);a.attack={slot:0,comboIndex:0,hitAt:0,endAt:1,hitIds:[],hitBuildings:[]};a.clipStart=.1;
 const state=pilotState(a);state.hp=999999;
 const packet={seq:1,time:0,state};assert.ok(receivePilot(w,'a',packet));a.attack.hitIds.push('b');a.attack.hitBuildings.push('wall');
 assert.ok(receivePilot(w,'a',{...packet,seq:2}));assert.deepEqual(a.attack.hitIds,['b']);assert.deepEqual(a.attack.hitBuildings,['wall']);assert.notEqual(a.hp,999999);
 a.hp=0;assert.equal(receivePilot(w,'a',{...packet,seq:3}),false);assert.equal(a.hp,0);
});

test('reconnect resumes above the last accepted pilot sequence and deployment resets position',()=>{
 const w=new World(data,false),a=w.add('a',false,1600,1600);a.pilotSeq=50000;
 const local=new LocalMotion({...data,battleMap:null});local.accept(w.snapshot(),'a',0);
 local.input('a',{x:1,y:0,aim:0,slot:a.slot},16);assert.ok(local.packet('a').seq>50000);
 a.x=2500;a.y=2400;a.deployedAt=10;local.accept(w.snapshot(),'a',30);
 assert.equal(local.render(a,30).x,2500);assert.equal(local.render(a,30).y,2400);
});

test('local movement covers the same distance at 10 and 60 FPS',()=>{
 function run(fps){const w=new World(data,false),a=w.add('a',false,1600,1600),local=new LocalMotion({...data,battleMap:null});local.accept(w.snapshot(),'a',0);for(let i=1;i<=fps;i++)local.input('a',{x:1,y:0,aim:0,slot:a.slot,boost:true},i*1000/fps);return local.render(a,1000).x;}
 assert.ok(Math.abs(run(10)-run(60))<.001);
});

test('redeployment unlocks locally at touchdown and delayed airborne echoes cannot freeze movement again',async()=>{
 const {entryPose,ENTRY_STYLES}=await import('../public/entry-animation.js');
 const w=new World(data,false),a=w.add('pilot',false,1000,1000);w.match.phase='active';
 a.entryAnimationStart=10;a.entryStartedAt=10;a.deployedAt=10;Object.assign(a,entryPose(a,1.2));w.time=11.2;
 const predictor=new LocalMotion(data),snap=w.snapshot();predictor.accept(snap,a.id,1000);
 assert.equal(predictor.render(snap.actors[0],1050).entryActive,true);
 const landed=predictor.settleEntry(a.id,1140,10+ENTRY_STYLES.slide.duration+.01);assert.equal(landed.entryActive,false);
 predictor.input(a.id,{x:1,y:0,slot:a.slot,aim:0,fire:true},1160);
 const moved=predictor.world.actors.get(a.id);assert.ok(moved.x>1000);const x=moved.x;
 predictor.accept({...snap,time:11.25},a.id,1165);
 assert.equal(predictor.world.actors.get(a.id).entryActive,false);
 predictor.input(a.id,{x:1,y:0,slot:a.slot,aim:0,fire:true},1180);
 assert.ok(predictor.world.actors.get(a.id).x>x);
 assert.ok(predictor.packet(a.id));
 const shown=predictor.render(snap.actors[0],1180);assert.equal(shown.entryActive,false);assert.ok(shown.moving);
});

test('authoritative touchdown before next render clears airborne elevation without delaying control',async()=>{
 const {entryPose}=await import('../public/entry-animation.js');
 const w=new World(data,false),a=w.add('pilot',false,1000,1000);w.match.phase='active';a.entryAnimationStart=10;a.entryStartedAt=10;a.deployedAt=10;Object.assign(a,entryPose(a,1.2));w.time=11.2;
 const predictor=new LocalMotion(data);predictor.accept(w.snapshot(),a.id,1000);
 Object.assign(a,entryPose(a,1.4),{entryStartedAt:null,entryLandedAt:11.34});w.time=11.4;predictor.accept(w.snapshot(),a.id,1200);
 const shown=predictor.render(w.snapshot().actors[0],1200);assert.equal(shown.elevation,1);assert.equal(shown.entryActive,false);
 predictor.input(a.id,{x:1,y:0,slot:a.slot,aim:0},1220);assert.ok(predictor.world.actors.get(a.id).x>1000);
});

test('authoritative system expiry overrides local active state with clock-adjusted one-second STUN',()=>{
 const w=new World(data,false),a=w.add('a');w.equip(a,{unit:'RX_79_BD_1'});w.time=10;a.systemId='EXAM';a.systemStartedAt=9;a.systemUntil=70;
 const local=new LocalMotion({...data,battleMap:null});local.accept(w.snapshot(),'a',0);local.world.time=12;const own=local.world.actors.get('a');own.systemStartedAt=11;
 a.systemId=null;a.systemForcedEndAt=10;a.stun='stun';a.stunUntil=11;local.accept(w.snapshot(),'a',20);
 assert.equal(own.systemId,null);assert.equal(own.stun,'stun');assert.equal(own.stunUntil,13);
});

for(const kind of ['stun','dead'])test(`local ${kind} inertia stays continuous across delayed echoes and server accepts motion only`,async()=>{
 const {receivePilot}=await import('../public/pilot-sync.js');
 const w=new World(data,false),a=w.add('a',false,1600,1600);
 a.vx=a.moveVX=400;a.vy=a.moveVY=50;a.clientControlled=true;
 const local=new LocalMotion({...data,battleMap:null});local.accept(w.snapshot(),'a',0);
 a.clipStart=.01;a.clip=kind==='dead'?'Common_Death':'Common_Daze';
 if(kind==='dead'){a.hp=0;a.dead=10;a.explosionAt=Infinity;}else{a.stun='daze';a.stunUntil=3;}
 w.freezeMotion(a);local.accept(w.snapshot(),'a',0);
 let lastX=local.render(a,0).x,lastStep=Infinity;
 for(let frame=1;frame<=60;frame++){
  const now=frame*1000/120;
  if(frame%5===0){const echo=w.snapshot();echo.actors[0].x-=300;echo.actors[0].vx=1;echo.actors[0].disabledMotion={x:1,y:0};local.accept(echo,'a',now);assert.equal(local.render(a,now).x,lastX,'echo cannot reset camera anchor');}
  local.input('a',{x:-1,y:-1,fire:true,boost:true,slot:a.slot},now);
  const shown=local.render(a,now),delta=shown.x-lastX;
  assert.ok(delta>0&&delta<=lastStep+1e-6,`inertia must decay: ${delta} / ${lastStep}`);lastX=shown.x;lastStep=delta;
  const packet=local.packet('a');assert.equal(packet.disabled.kind,kind);
  packet.state.hp=999999;packet.state.attack={slot:0};packet.shots=[{slot:1,x:1,y:1,angle:0,speed:1,life:1}];
  const hp=a.hp,shots=w.projectiles.length;assert.equal(receivePilot(w,'a',packet),true);
  assert.equal(a.hp,hp);assert.equal(a.attack,null);assert.equal(w.projectiles.length,shots);assert.equal(a.x,shown.x);
  w.step(1/120);assert.equal(a.x,shown.x,'server must not integrate client inertia twice');
 }
 assert.ok(lastX>1700);assert.equal(local.render(a,500).hp,a.hp);
 const stale=local.packet('a');a.deployedAt=77;assert.equal(receivePilot(w,'a',stale),false);
});
