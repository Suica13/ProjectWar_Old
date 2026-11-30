import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {weaponAimRings} from '../public/weapon-aim-rings.js';import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';import {equipmentFor} from '../public/editor-model.js';import {replaceMainWeapon} from '../public/weapon-loadout.js';
const source=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
function fixture(){const data=structuredClone(source),world=new World(data,false),a=world.add('a',false,1000,1000),m=unitData(data,a);a.slot=1;a.input.slot=1;m.kitSecondarySlots[a.kit]=[2];a.secondarySlot=2;return {world,a,m};}
test('fixed weapons can be removed, moved into main slots and configured as replacements',()=>{
 const a=readArmory(),c=a.units.RGM_79,kit=c.kits[0].id,rows=equipmentFor(a,'RGM_79',kit);const fixed=rows.find(r=>r.role==='secondary'&&!a.weapons[r.key].weapon.actionWeapon&&!/^Common_Push/.test(r.key));fixed.role='primary';fixed.order=3;c.kitEquipment??={};c.kitEquipment[kit]=rows;
 const cross='Common_DoubleCannon';c.fixedSlots[Math.max(...Object.keys({...c.fixedSlots,...c.handheldSlots}).map(Number))+1]=cross;c.mainWeaponSlots??={};c.mainWeaponSlots[2]=[fixed.key,cross];
 const d=compileArmaments(source,a),m=unitData(d,'RGM_79'),token=replaceMainWeapon(m,kit,2,cross),equipped=unitData(d,{unitId:'RGM_79',kit:token});assert.ok(equipped.kitMainSlots[token].some(s=>equipped.weapons[s].id===cross));
 c.kitEquipment[kit]=rows.filter(r=>r!==fixed);assert.doesNotThrow(()=>compileArmaments(source,a));
});
test('primary and secondary missile locks progress independently, secondary ring stays smaller when full',()=>{
 const {world,a,m}=fixture(),b=world.add('b',false,1400,1000);b.team=1;a.team=0;a.x=1000;a.y=1000;b.x=1400;b.y=1000;a.switchUntil=0;
 m.weapons[1]={...m.weapons[1],lockSeconds:1,tuning:{...m.weapons[1].tuning,range:2000}};m.weapons[2]={...m.weapons[1],lockSeconds:2};
 const input={aim:0,aimX:1400,aimY:1000,aimZoom:1};for(let i=0;i<60;i++){world.updateMissileLock(a,m.weapons[1],input,1/60);world.updateMissileLock(a,m.weapons[2],input,1/60,true);}
 assert.ok(a.missileLockProgress>.99);assert.ok(Math.abs(a.secondaryLockProgress-.5)<.01);a.secondaryLockProgress=1;const rings=weaponAimRings(m,a);assert.equal(rings.length,2);assert.equal(rings[0].radius,45);assert.equal(rings[1].radius,36);
});
test('two charged weapons charge and release independently with full-stage secondary projectile',()=>{
 const {world,a,m}=fixture(),base=structuredClone(m.weapons[1]);for(const slot of [1,2]){m.weapons[slot]={...structuredClone(base),chargeSeconds:slot===1?.3:.6,infiniteAmmo:true,energyMode:'free',energyCost:0,heat:null,burst:{count:1,interval:.1,cooldown:.2},fullCharge:{damage:123,speed:2222,lifetime:2},tuning:{...base.tuning,windup:0,interval:.2}};}
 world.input(a.id,{slot:1,fire:true,secondary:true,aim:0});for(let i=0;i<45;i++)world.step(1/60);assert.ok(a.charging&&a.secondaryCharging);assert.equal(a.chargeElapsed,.3);assert.equal(a.secondaryChargeElapsed,.6);
 world.input(a.id,{slot:1,fire:true,secondary:false,aim:0});world.step(1/60);assert.ok(a.charging);const p=world.projectiles.find(p=>p.slot===2);assert.ok(p);assert.equal(p.chargeMultiplier,1.5);assert.equal(p.speed,2222);
 world.input(a.id,{slot:1,fire:false,secondary:false,aim:0});for(let i=0;i<3;i++)world.step(1/60);assert.ok(world.projectiles.some(p=>p.slot===1&&p.chargeMultiplier===1.5));
});

