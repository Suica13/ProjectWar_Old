import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {pilotState} from '../public/pilot-sync.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('fixed machine gun and missile volleys keep one animation start and renew hold on every projectile',()=>{
 for(const category of ['machine_gun','missile']){
 const model=[data,...Object.values(data.roster)].find(m=>m.weapons.some(w=>w.category===category&&w.continuousFirePose&&w.clip));const slot=model.weapons.findIndex(w=>w.category===category&&w.continuousFirePose&&w.clip);
 const world=new World(model,false),a=world.add('a');a.ammo[slot]=100;a.en=10000;a.secondaryRemaining=1;world.time=10;world.emit(a,slot,true);const start=a.secondaryClipStart;
 for(let i=1;i<7;i++){world.time=10+i*.1;world.emit(a,slot,true);assert.equal(a.secondaryClipStart,start,category);assert.equal(a.firePoseStart[slot],10);assert.ok(a.secondaryClipUntil>world.time+2);}
 const packet=pilotState(a,20);assert.equal(packet.firePoseStart[slot],30);assert.equal(packet.secondaryClipStart,start+20);
 world.time=14;world.emit(a,slot,true);assert.equal(a.secondaryClipStart,14);
 }
});
test('artillery and single-shot weapons retain per-shot animation timing',()=>{
 for(const model of [data,...Object.values(data.roster)])for(const weapon of model.weapons)if(weapon.mortar||weapon.category==='bazooka')assert.ok(!weapon.continuousFirePose);
});
