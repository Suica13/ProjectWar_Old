import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {actorLocalPose,visible,muzzlePosition} from '../public/skeleton.js';import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),armory=readArmory();
test('machine gun and beam poses hold until two seconds after the latest shot and then fade out',()=>{
 for(const slot of [1,3]){const world=new World(data,false),a=world.add('test');a.slot=slot;a.lastShot[slot]=10;a.clipStart=10;a.moving=false;
 const idle={...a,lastShot:a.lastShot.map(()=>-100)};
 assert.notDeepEqual(actorLocalPose(data,a,11.9).RightArm,actorLocalPose(data,idle,11.9).RightArm);
 assert.deepEqual(actorLocalPose(data,a,12.2),actorLocalPose(data,idle,12.2));
 a.lastShot[slot]=11.8;assert.notDeepEqual(actorLocalPose(data,a,13.7).RightArm,actorLocalPose(data,idle,13.7).RightArm);
 }
});
test('every secondary shot renews the two-second pose hold without creating an action lock',()=>{
 const world=new World(data,false),a=world.add('test');world.time=10;a.secondarySlot=1;world.emit(a,1,true);assert.equal(a.secondaryClipStart,10);assert.ok(Math.abs(a.secondaryClipUntil-12.12)<1e-8);world.time=10.5;world.emit(a,1,true);assert.ok(Math.abs(a.secondaryClipUntil-12.62)<1e-8);assert.equal(a.attack,null);
});
test('Lv2 entries reuse their Lv1 attack and presentation, and keep upgrades out of existing loadouts',()=>{
 let count=0;for(const e of Object.values(armory.weapons)){const key=e.libraryVariant?.upgradeOf;if(!key)continue;const base=armory.weapons[key];assert.ok(base,key);assert.equal(e.weapon.level,2);assert.deepEqual(e.weapon.attack,base.weapon.attack,e.id);assert.equal(e.weapon.clip,base.weapon.clip);assert.equal(e.weapon.template,base.weapon.template);assert.deepEqual(e.presentation.animations,base.presentation.animations);assert.deepEqual(e.presentation.textures,base.presentation.textures);assert.deepEqual(e.weapon.projectile,base.weapon.projectile);count++;}
 assert.ok(count>10);
 for(const c of Object.values(armory.units))for(const key of [...Object.values(c.handheldSlots),...Object.values(c.kitMelee)])assert.ok(!armory.weapons[key].libraryVariant?.upgradeOf);
});
test('same-texture native ranged variants have separate editor descriptions and normal release names',()=>{
 for(const id of ['EF_GroundTypeBeamRifle_LateType','EF_HypeBazooka_ACE','EF_90mmMG_L','EF_HypeBazooka_Double']){const e=armory.weapons[id];assert.ok(e);assert.match(e.name,/\[.*\]/);assert.ok(!e.weapon.name.includes('['));assert.ok(e.presentation.layers.length);}
});

test('new same-texture weapons mount on another MS and have visible art at rest and on attack',()=>{
 for(const entry of Object.values(armory.weapons).filter(e=>e.sharedTextureVariant&&!e.libraryVariant?.upgradeOf)){
  const a=structuredClone(armory);a.roster={};const c=a.units.RGM_79,slot=entry.weapon.type==='melee'?0:1;c.allowedWeapons.push(entry.id);c.handheldSlots[slot]=entry.id;
  if(slot===0)for(const kit of c.kits)c.kitMelee[kit.id]=entry.id;
  const model=compileArmaments({...data,roster:{}},a),world=new World(model,false),actor=world.add('variant');actor.slot=slot;
  for(const attack of [null,{slot,comboIndex:0}]){actor.attack=attack;const held=model.unit.layers.filter(l=>l.visibleWhen?.heldWeapon===entry.weapon.id);assert.ok(held.some(l=>visible(l,actor,model,1)),entry.id);const p=muzzlePosition(model,actor,slot,1);assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y),entry.id);}
 }
});
