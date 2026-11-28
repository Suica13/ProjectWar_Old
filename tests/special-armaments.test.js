import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {unitData,secondarySlots} from '../public/catalog.js';import {muzzlePosition,visible} from '../public/skeleton.js';import {pilotState,receivePilot} from '../public/pilot-sync.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));const step=(w,n)=>{for(let i=0;i<n;i++)w.step(1/60);};
function setup(id,kit){const w=new World(data,false),a=w.add('a',false,1000,1000,id);w.equip(a,{unit:id,kit});return{w,a};}
test('artillery accepts an in-range point once, holds position and drops native shells after delay',()=>{
 const{w,a}=setup('RX_75'),m=unitData(data,a),slot=m.weapons.findIndex(w=>w.mortar),ammo=a.ammo[slot];const request={slot,x:1300,y:1000,nonce:1};
 w.input(a.id,{slot:a.slot,x:1,artillery:request});step(w,1);assert.ok(a.artillery);assert.equal(a.x,1000);assert.equal(a.ammo[slot],ammo);step(w,120);assert.equal(w.projectiles.length,0);step(w,16);assert.ok(a.ammo[slot]<ammo);const p=w.projectiles[0];assert.ok(p.artillery);assert.equal(p.speed,0);assert.ok(p.flightRemaining>2.9);
 const target=w.add('target',false,p.x,p.y,'RGM_79');target.team=1;target.hp=100000;w.input(target.id,{slot:1});const hp=target.hp;step(w,170);assert.equal(target.hp,hp);step(w,20);assert.ok(target.hp<hp);step(w,190);assert.equal(a.artillery,null);assert.equal(a.ammo[slot],ammo-m.weapons[slot].mortar.count);w.input(a.id,{slot:a.slot,x:1});step(w,60);assert.ok(a.x>1000);
});
test('artillery rejects out of range and cancels further rounds on stun',()=>{const{w,a}=setup('RX_75'),m=unitData(data,a),slot=m.weapons.findIndex(w=>w.mortar);w.input(a.id,{slot:a.slot,artillery:{slot,x:8000,y:1000,nonce:1}});step(w,1);assert.equal(w.projectiles.length,0);w.input(a.id,{slot:a.slot,artillery:{slot,x:1300,y:1000,nonce:2}});step(w,1);const ammo=a.ammo[slot];a.stun='stagger';a.stunUntil=w.time+1;step(w,25);assert.equal(a.artillery,null);assert.equal(a.ammo[slot],ammo);});
test('wire missile steers for one second then flies straight and has a selectable secondary slot',()=>{const{w,a}=setup('RX_79_BD_1','kit_0'),m=unitData(data,a),slot=m.weapons.findIndex(w=>w.projectile?.wireSeconds);assert.ok(secondarySlots(m,a.kit).includes(slot));const b=w.add('b',false,2000,1500,'RGM_79');b.team=1;a.lock=b.id;a.secondarySlot=slot;w.emit(a,slot,true);assert.equal(w.projectiles.pop().target,null);a.missileLockProgress=1;a.missileLockTarget=b.id;w.emit(a,slot,true);const p=w.projectiles[0];assert.equal(p.target,b.id);const before=p.angle;step(w,10);assert.notEqual(p.angle,before);step(w,55);const angle=p.angle;b.x=500;b.y=2000;step(w,8);assert.equal(p.target,null);assert.equal(p.angle,angle);});
test('transformation uses form muzzle offsets and removes fake/paired barrels from selection',()=>{for(const id of ['MS_06V','RTX_440','RX_75R','YMT_05']){const{w,a}=setup(id);a.transformed=true;const m=unitData(data,a),form=m.unit.abilities.find(s=>s.type==='transform').form;for(const slot of secondarySlots(m,a.kit)){assert.ok(form.weaponIds.includes(m.weapons[slot].id));assert.ok(!/_Fake$|_L$|_R$/.test(m.weapons[slot].id));const p=muzzlePosition(data,a,slot,w.time);assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y));}if(id==='MS_06V')assert.ok(secondarySlots(m,a.kit).some(s=>m.weapons[s].mortar));}});
test('airborne shots preserve projected muzzle height without shifting ground collision',()=>{const{w,a}=setup('MS_07H');a.elevation=72;const slot=secondarySlots(unitData(data,a),a.kit)[0];w.muzzle=(actor,s)=>muzzlePosition(data,actor,s,w.time);const expected=w.muzzle(a,slot);w.emit(a,slot,true);const p=w.projectiles[0];assert.equal(p.elevation,72);assert.ok(Math.abs(p.y-expected.y)<100);assert.equal(p.initialElevation,72);});
test('sniper idle and attack layers respond to heldAttacking, guns do not overlap',()=>{const{a}=setup('RGM_79_G_SP'),m=unitData(data,a);a.slot=m.weapons.findIndex(w=>w.id==='EF_LongRangeBeamSniperRifle');const idle=m.unit.layers.find(l=>l.name==='EF_LongRangeBeamSniperRifle_Idle'),attack=m.unit.layers.find(l=>l.name==='EF_LongRangeBeamSniperRifle_Attack');assert.ok(visible(idle,a,m));assert.ok(!visible(attack,a,m));a.attack={slot:a.slot};assert.ok(!visible(idle,a,m));assert.ok(visible(attack,a,m));});
test('H activates secondary native boost ability independently of HADES',()=>{const{w,a}=setup('RX_80PR_GroundType');a.en=500;w.input(a.id,{slot:a.slot,boostSystem:true});step(w,61);assert.equal(a.systemId,'Common_FullBoost');});

test('local artillery sends finalized falling-shell payloads and server accepts each packet once',async()=>{
 const{LocalMotion}=await import('../public/network-motion.js');const{w,a}=setup('RX_75'),motion=new LocalMotion(data);motion.accept(w.snapshot(),a.id,0);const slot=unitData(data,a).weapons.findIndex(w=>w.mortar);
 motion.input(a.id,{slot:a.slot,artillery:{slot,x:1300,y:1000,nonce:1}},100);step(motion.world,140);const packet=motion.packet(a.id);assert.ok(packet.shots.length>0);for(const p of packet.shots){assert.ok(p.artillery);assert.equal(p.speed,0);assert.equal(p.flightRemaining,3);assert.deepEqual({x:p.x,y:p.y},p.groundTarget);}
 assert.ok(receivePilot(w,a.id,packet));const count=w.projectiles.length;assert.equal(receivePilot(w,a.id,packet),false);assert.equal(w.projectiles.length,count);
});
test('every unit retains tackle alongside native special weapons',()=>{for(const m of [data,...Object.values(data.roster)])assert.equal(m.skills[0]?.id,'Common_Push_A',m.unit.id);});

test('all mortar rounds and recovery follow the source action timeline',()=>{
 for(const m of [data,...Object.values(data.roster)])for(const weapon of m.weapons.filter(w=>w.mortar&&!w.disabled)){
  let t=0;const shots=[];for(const action of weapon.attack.steps){t+=action.delay||0;for(let i=0;i<(action.shots||0);i++)shots.push({time:t,barrel:action.muzzleIndex||0});}
  assert.deepEqual(weapon.mortar.schedule,shots,weapon.id);assert.equal(weapon.mortar.channel,t);assert.ok(shots[0].time>1);
 }
});
test('Gouf first finger shot follows the animated left arm and heat rod uses its right arm',()=>{
 const{w,a}=setup('MS_07B'),m=unitData(data,a);w.muzzle=(a,s)=>muzzlePosition(data,a,s,w.time);a.slot=1;
 const gun=m.weapons[1];assert.equal(gun.muzzle.bone,'LeftArm');w.emit(a,1);const expected=w.muzzle(a,1);assert.equal(w.projectiles[0].x,expected.x);assert.equal(w.projectiles[0].y,expected.y);
 const rod=m.weapons.find(w=>w.projectile?.tether);assert.equal(rod.muzzle.bone,'RightArm');assert.equal(rod.secondaryWindup,.5);assert.ok(rod.tuning.range<300);assert.ok(!rod.projectile.trail);a.slot=0;a.secondarySlot=m.weapons.indexOf(rod);a.secondaryClipUntil=1;for(const layer of m.unit.layers.filter(l=>/HeatSword/.test(l.name)))assert.equal(visible(layer,a,m,.6),false);
});
test('wire missile lock fills over time before guidance becomes available',()=>{
 const{w,a}=setup('RX_79_BD_1'),m=unitData(data,a),gun=m.weapons.find(w=>w.projectile?.wireSeconds),b=w.add('b',false,1250,1000,'RGM_79');b.team=1;a.lock=b.id;
 const input={aim:0,aimX:b.x,aimY:b.y,viewX:a.x,viewY:a.y};for(let i=0;i<Math.floor(gun.lockSeconds*30);i++)w.updateMissileLock(a,gun,input,1/60);assert.ok(a.missileLockProgress>0&&a.missileLockProgress<1);for(let i=0;i<Math.ceil(gun.lockSeconds*30)+1;i++)w.updateMissileLock(a,gun,input,1/60);assert.equal(a.missileLockProgress,1);
});
