import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory} from '../tools/build-armaments.mjs';import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {replaceMainWeapon} from '../public/weapon-loadout.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),armory=readArmory();
test('four MG families share 100mm parameters and retain three-round variants',()=>{
 const base=armory.weapons.EF_100mmMG.weapon.parameters;
 for(const[key,e]of Object.entries(armory.weapons))if(/^(EF_(100mmMG|90mmMG)|ZN_(MMP80MG|120mmMG))/.test(key)&&!key.endsWith('_Burst3')){
  assert.deepEqual(e.weapon.parameters,base,key);assert.equal(e.weapon.nativePayload.DpDamage,75,key);
  const v=armory.weapons[key+'_Burst3'];assert.ok(v,key);assert.equal(v.weapon.damagePerShot,1035);assert.equal(v.weapon.nativePayload.DpDamage,90);assert.equal(v.weapon.projectile.spreadAngle,3);assert.equal(v.weapon.volley.count,3);assert.deepEqual(v.presentation,e.presentation);
 }
 for(const e of Object.values(armory.weapons))if(e.weapon.category==='machine_gun'&&!e.id.endsWith('_Burst3'))assert.equal(e.weapon.nativePayload.DpDamage,75,e.id);
});
test('equipped burst MG emits three rounds with authored muzzle layers and consumes three rounds',()=>{
 const m=data.roster.RGM_79_G,kit='machine_gun',index=m.weaponLoadouts[kit].main.indexOf('EF_100mmMG');
 const token=replaceMainWeapon(m,kit,index,'EF_100mmMG_Burst3'),w=new World(data,false),a=w.add('pilot',false,1000,1000,'RGM_79_G');w.equip(a,{unit:'RGM_79_G',kit:token});
 const model=unitData(data,a),slot=model.kitSlots[token],gun=model.weapons[slot];assert.equal(gun.fireMode,'burst');assert.ok(model.unit.layers.some(l=>l.name===gun.muzzle.layer&&!l.hidden));
 a.slot=slot;a.primarySlot=slot;a.switchUntil=0;const ammo=a.ammo[slot],shots=[],emit=w.emit.bind(w);w.emit=(...args)=>{shots.push(w.time);return emit(...args);};
 w.input(a.id,{slot,fire:true});for(let i=0;i<120&&shots.length<3;i++)w.step(1/60);assert.equal(shots.length,3);assert.ok(Math.abs(a.weaponReady[slot]-shots[2]-.5)<1e-6);for(let i=0;i<120;i++)w.step(1/60);assert.equal(shots.length,3);assert.equal(a.ammo[slot],ammo-3);w.input(a.id,{slot,fire:false});for(let i=0;i<60;i++)w.step(1/60);
 assert.equal(shots.length,3);assert.equal(a.ammo[slot],ammo-3);assert.ok(Math.abs(shots[1]-shots[0]-.13)<.02);assert.ok(Math.abs(shots[2]-shots[1]-.13)<.02);
 for(let i=0;i<120;i++)w.step(1/60);assert.equal(shots.length,3);
 w.input(a.id,{slot,fire:true});for(let i=0;i<90;i++)w.step(1/60);assert.equal(shots.length,6);w.input(a.id,{slot,fire:false});for(let i=0;i<60;i++)w.step(1/60);assert.equal(shots.length,6);assert.equal(a.ammo[slot],ammo-6);
});
