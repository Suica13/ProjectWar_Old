import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory} from '../tools/build-armaments.mjs';import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {replaceMainWeapon} from '../public/weapon-loadout.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),armory=readArmory();
test('MG variants are independent editable weapons with explicit burst behavior',()=>{
 for(const key of ['EF_100mmMG','EF_90mmMG','ZN_MMP80MG','ZN_120mmMG']){
  const base=armory.weapons[key],burst=armory.weapons[key+'_Burst3'];assert.ok(base&&burst,key);assert.notEqual(base,burst);assert.notEqual(base.weapon,burst.weapon);assert.equal(burst.weapon.volley.count,3);assert.ok(burst.weapon.parameters.magazine>0);
  assert.notEqual(base.id,burst.id);assert.ok(burst.weapon.burstRecovery>=0);
 }
});
test('equipped burst MG emits three rounds with authored muzzle layers and consumes three rounds',()=>{
 const m=data.roster.RGM_79_G,kit='machine_gun',index=m.weaponLoadouts[kit].main.findIndex(k=>k.startsWith('EF_100mmMG'));
 m.weaponReplacements[m.weaponLoadouts[kit].mainOrders[index]-1]=['EF_100mmMG_Burst3'];
 const token=replaceMainWeapon(m,kit,index,'EF_100mmMG_Burst3'),w=new World(data,false),a=w.add('pilot',false,1000,1000,'RGM_79_G');w.equip(a,{unit:'RGM_79_G',kit:token});
 const model=unitData(data,a),slot=model.kitSlots[token],gun=model.weapons[slot];assert.equal(gun.fireMode,'burst');assert.ok(model.unit.layers.some(l=>l.name===gun.muzzle.layer&&!l.hidden));
 a.slot=slot;a.primarySlot=slot;a.switchUntil=0;const ammo=a.ammo[slot],shots=[],emit=w.emit.bind(w);w.emit=(...args)=>{shots.push(w.time);return emit(...args);};
 w.input(a.id,{slot,fire:true});for(let i=0;i<120&&shots.length<3;i++)w.step(1/60);assert.equal(shots.length,3);assert.ok(Math.abs(a.weaponReady[slot]-shots[2]-gun.burstRecovery)<1e-6);for(let i=0;i<120;i++)w.step(1/60);assert.equal(shots.length,3);assert.equal(a.ammo[slot],ammo-3);w.input(a.id,{slot,fire:false});for(let i=0;i<60;i++)w.step(1/60);
 assert.equal(shots.length,3);assert.equal(a.ammo[slot],ammo-3);assert.ok(Math.abs(shots[1]-shots[0]-gun.volley.interval)<.02);assert.ok(Math.abs(shots[2]-shots[1]-gun.volley.interval)<.02);
 for(let i=0;i<120;i++)w.step(1/60);assert.equal(shots.length,3);
 w.input(a.id,{slot,fire:true});for(let i=0;i<90;i++)w.step(1/60);assert.equal(shots.length,6);w.input(a.id,{slot,fire:false});for(let i=0;i<60;i++)w.step(1/60);assert.equal(shots.length,6);assert.equal(a.ammo[slot],ammo-6);
});
