import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {unitData,mainSlots,secondarySlots} from '../public/catalog.js';import {muzzlePosition,actorLocalPose} from '../public/skeleton.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
const step=(w,seconds)=>{for(let t=0;t<seconds-1e-8;t+=1/60)w.step(1/60)};
function setup(unit='RX_77_2',kit='kit_2') {const w=new World(data,false),a=w.add('a');w.equip(a,{unit,kit});a.x=1000;a.y=1000;a.angle=0;w.muzzle=(a,s)=>muzzlePosition(data,a,s,w.time);return {w,a};}
test('Guncannon has source kits, cannon/missile mounts, native melee and bound mortar',()=>{
 const m=unitData(data,'RX_77_2');for(const kit of ['kit_2','kit_4'])assert.ok(mainSlots(m,kit).every(s=>m.weapons[s]));assert.equal(m.weapons[0].combos.length,2);assert.ok(m.weapons.some(w=>w.mortar));assert.equal(m.skills.length,1);
 const {w,a}=setup();for(const slot of [0,1,2,3,4]) {a.slot=slot;const point=muzzlePosition(data,a,slot,w.time);assert.ok(Number.isFinite(point.x)&&Number.isFinite(point.y));}
});
test('full charge waits for release and spends energy exactly once',()=>{
 const {w,a}=setup(),en=a.en;w.input('a',{slot:1,fire:true,aim:0});step(w,1.9);assert.equal(a.lastShot[1],-10);assert.equal(a.en,en);assert.ok(a.charging);step(w,.2);assert.equal(a.chargeElapsed,2);assert.equal(a.lastShot[1],-10);
 const pose=actorLocalPose(data,a,w.time);for(const bone of Object.values(pose))for(const v of Object.values(bone))assert.ok(Number.isFinite(v));
 w.input('a',{slot:1,fire:false,aim:0});step(w,1/60);assert.ok(a.lastShot[1]>0);assert.equal(a.en,en-unitData(data,a).weapons[1].energyCost);assert.equal(a.charging,false);step(w,1);assert.equal(a.en,en-unitData(data,a).weapons[1].energyCost);
});
test('weapon switch, guard and stagger cancel charging',()=>{
 for(const action of ['switch','guard','stun']){const {w,a}=setup();w.input('a',{slot:1,fire:true});step(w,1);if(action==='stun'){a.stun='daze';a.stunUntil=w.time+1;}else w.input('a',{slot:action==='switch'?0:1,fire:action!=='release',guard:action==='guard'});step(w,.1);assert.equal(a.chargeElapsed,0,action);assert.equal(a.charging,false,action);assert.equal(a.lastShot[1],-10,action);}
});
test('missile acquisition requires one second and only completed launches guide',()=>{
 for(const seconds of [.4,1.1]){const {w,a}=setup('RGM_79_G','missile_launcher');const b=w.add('b',false,1800,1000);b.team=1;w.input('a',{slot:a.primarySlot,lock:'b',aim:0});step(w,seconds);assert.equal(a.missileLockTarget,'b');assert.equal(a.missileLockProgress>=1,seconds>1);w.input('a',{slot:a.primarySlot,lock:'b',aim:0,fire:true});step(w,.4);assert.ok(w.projectiles.length);assert.ok(w.projectiles.every(p=>p.target===(seconds>1?'b':null)));}
});
test('circle target preference, lost target, friend/dead filtering and slot validation',()=>{
 const {w,a}=setup('RX_77_2','kit_4');const b=w.add('b',false,1600,1000),c=w.add('c',false,1650,1020);b.team=c.team=1;a.secondarySlot=4;a.slot=1;a.input.slot=1;
 w.input('a',{slot:1,aimX:1600,aimY:1000,aimZoom:1,aim:0});step(w,1);assert.equal(a.secondaryLockTarget,'b');
 w.input('a',{slot:1,lock:'c',aimX:1600,aimY:1000,aim:0});step(w,.1);assert.equal(a.secondaryLockTarget,'c');assert.ok(a.secondaryLockProgress<.1);
 w.input('a',{slot:1,aimX:2500,aimY:2000,aim:0});step(w,.1);assert.equal(a.secondaryLockTarget,null);assert.equal(a.secondaryLockProgress,0);
 b.team=0;c.hp=0;c.dead=10;w.input('a',{slot:1,aimX:1600,aimY:1000,aim:0});step(w,.1);assert.equal(a.secondaryLockTarget,null);
 w.input('a',{slot:3});assert.notEqual(a.input.slot,3);
});

test('early release fires normally and full charge fires with bonus exactly once',()=>{
 for(const seconds of [.5,2.2]){const {w,a}=setup();w.input('a',{slot:1,fire:true});step(w,seconds);w.input('a',{slot:1,fire:false});step(w,1/60);assert.equal(w.projectiles.length,1);assert.equal(w.projectiles[0].chargeMultiplier,seconds>2?1.5:1);assert.equal(w.events.filter(e=>e.type==='chargeReady').length,seconds>2?1:0);}
});
test('shoulder cannon fires both mounts simultaneously and missiles carry three native ten-shot cycles',()=>{
 const {w,a}=setup();a.secondarySlot=3;w.input('a',{slot:1,secondary:true});step(w,.3);const shots=w.projectiles;assert.equal(shots.length,2);assert.equal(shots[0].t,shots[1].t);assert.notEqual(shots[0].y,shots[1].y);assert.equal(a.ammo[3],4);
 const m=setup('RX_77_2','kit_4');m.a.secondarySlot=4;m.a.slot=1;m.a.input.slot=1;assert.equal(m.a.ammo[4],30);let fired=0;const emit=m.w.event.bind(m.w);m.w.event=(type,payload)=>{if(type==='fire')fired++;return emit(type,payload);};m.w.input('a',{slot:1,secondary:true});step(m.w,1.7);assert.equal(m.a.ammo[4],20);assert.equal(fired,10);
});

test('charged projectile carries configured charged damage and DP into hit resolution',()=>{
 for(const seconds of [.5,2.2]){const {w,a}=setup();const b=w.add('target',false,1500,1000);b.team=1;b.shield=0;const gun=unitData(data,a).weapons[1];gun.projectile.spreadAngle=0;gun.projectile.chargedSpreadAngle=0;w.muzzle=()=>({x:a.x,y:a.y,angle:0});let applied;w.damage=(target,owner,weapon)=>{applied=weapon;};w.input('a',{slot:1,fire:true,aim:0});step(w,seconds);w.input('a',{slot:1,fire:false,aim:0});step(w,1.5);assert.ok(applied);const base=unitData(data,a).weapons[1],factor=seconds>2?1.5:1;assert.equal(applied.nativePayload.DpDamage,seconds>2?(base.fullCharge?.dpDamage??base.nativePayload.DpDamage*factor):base.nativePayload.DpDamage);for(const [kind,value] of Object.entries(base.damageComponents))assert.equal(applied.damageComponents[kind],seconds>2?(base.fullCharge?.damageComponents?.[kind]??value*factor):value);}
});

test('full charge uses distinct native spherical loop and ready sound',()=>{
 const weapon=unitData(data,'RX_77_2').weapons[1];assert.equal(weapon.chargeFullEffect,'Beam_Charge_4_Pink');assert.notEqual(weapon.chargeEffect,weapon.chargeFullEffect);const effect=data.effects[weapon.chargeFullEffect];assert.equal(effect.frames,12);assert.equal(effect.fps,5);assert.equal(effect.scaleFrom,.45);assert.equal(data.audio.chargeReady.file,'sounds/CriticalAttack_1.wav');assert.ok(fs.existsSync(new URL('../public/assets/effects/'+effect.texture,import.meta.url)));
});

test('Guncannon missiles have native damage, unchanged DP and 30 rounds',()=>{
 const weapon=unitData(data,'RX_77_2').weapons[4];assert.equal(weapon.tuning.magazine,30);assert.equal(weapon.damagePerShot,1000);assert.equal(weapon.damageComponents.shell,1000);assert.equal(weapon.nativePayload.DpDamage,75);
});

test('missile full acquisition sounds once and sounds again only after reacquisition',()=>{
 const {w,a}=setup('RX_77_2','kit_4');a.secondarySlot=4;a.slot=1;a.input.slot=1;const b=w.add('target',false,1600,1000);b.team=1;
 let sounds=0;const event=w.event.bind(w);w.event=(type,payload)=>{if(type==='missileLockReady')sounds++;return event(type,payload);};
 w.input('a',{slot:1,lock:'target'});step(w,5);assert.equal(sounds,1);
 w.input('a',{slot:1,aimX:1000,aimY:2000});step(w,.1);w.input('a',{slot:1,lock:'target'});step(w,3.1);assert.equal(sounds,2);
});
test('handheld cannon collides with the first enemy instead of passing through to the cursor',()=>{
 const {w,a}=setup('RGM_79_G','cannon');a.slot=a.primarySlot;a.input.slot=a.slot;
 const b=w.add('crossing',false,1300,1000);b.team=1;b.spawnProtectedUntil=0;const hp=b.hp;
 w.input('a',{slot:a.slot,aim:0,aimX:1900,aimY:1000,fire:true});step(w,.1);w.input('a',{slot:a.slot,aim:0,aimX:1900,aimY:1000});
 for(let i=0;i<60&&!w.projectiles.length;i++)w.step(1/60);
 assert.ok(w.projectiles.length);assert.equal(w.projectiles[0].groundTarget,null);
 step(w,.5);assert.ok(b.hp<hp);assert.equal(w.projectiles.length,0);
});
