import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {actorLocalPose,muzzlePosition,visible} from '../public/skeleton.js';
const source=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url))),armory=readArmory();
test('armory compiler is deterministic and preserves native weapons, mount geometry and kit costs',()=>{
 const built=compileArmaments(source,armory);assert.equal(JSON.stringify(compileArmaments(built,armory)),JSON.stringify(built));
 for(const model of [source,...Object.values(source.roster)]){
  const actual=unitData(built,model.unit.id);assert.equal(JSON.stringify(actual.weapons),JSON.stringify(model.weapons));assert.deepEqual(actual.unit.layers,model.unit.layers);assert.deepEqual(actual.unit.weaponKits,model.unit.weaponKits);
 }
});
test('all handheld weapons can mount and fire or swing on every unit when explicitly permitted',()=>{
 for(const id of ['RGM_79','MS_06F','MS_14A'])for(const [key,e] of ['EF_100mmMG','ZN_120mmMG','EF_BeamSaber_AF','EF_GroundTypeMissileLauncher'].map(key=>[key,armory.weapons[key]])){
  const config=structuredClone(armory),unit=config.units[id],slot=e.weapon.type==='melee'?0:1;
  unit.allowedWeapons.push(key);unit.handheldSlots[slot]=key;
  if(slot===0)for(const kit of unit.kits)unit.kitMelee[kit.id]=key;
  if(slot===1)for(const kit of unit.kits){unit.kitSlots[kit.id]=1;unit.kitMainSlots[kit.id]=[0,1];}
  unit.acquisitionPreset=null;unit.aiPresets=[];for(const k of Object.keys(unit.kitEquipment||{}))if(!unit.kits.some(x=>x.id===k))delete unit.kitEquipment[k];unit.defaultWeaponKit=unit.kits[0].id;unit.kitEquipment??={};for(const kit of unit.kits)unit.kitEquipment[kit.id]=slot===0?[{key,role:'primary',order:1}]:[{key:unit.handheldSlots[0],role:'primary',order:1},{key,role:'primary',order:2}];
  config.roster={};const input={...source,roster:id==='RGM_79'?{}:{[id]:source.roster[id]}};const data=compileArmaments(input,config);for(const m of [data,...Object.values(data.roster||{})])if(!m.unit.weaponKits.some(k=>k.id===m.unit.defaultWeaponKit))m.unit.defaultWeaponKit=m.unit.weaponKits[0].id;const world=new World(data,false),actor=world.add('test',false,1000,1000,id),kit=unit.kits[0].id;
  world.equip(actor,{unit:id,kit});actor.slot=slot;actor.input.slot=slot;const model=unitData(data,actor);
  assert.equal(model.weapons[slot].id,e.weapon.id);
  const pose=actorLocalPose(data,actor,0);assert.ok(Object.values(pose).every(b=>typeof b!=='object'||Object.values(b).every(Number.isFinite)));
  const muzzle=muzzlePosition(data,actor,slot,0);assert.ok(Number.isFinite(muzzle.x)&&Number.isFinite(muzzle.y),`${id}/${key}`);
  const held=model.unit.layers.filter(l=>visible(l,actor,model)&&e.presentation.layers.some(p=>l.name.endsWith(p.name)));
  assert.ok(held.length,`${id}/${key} missing held layer`);
  for(const layer of held){const texture=model.unit.materials.textures[layer.texture];assert.ok(fs.existsSync(new URL('../public/assets/'+(texture.startsWith('@/')?texture.slice(2):`units/${id}/${texture}`),import.meta.url)));}
  world.input(actor.id,{slot,fire:true,aim:0});for(let i=0;i<30;i++)world.step(1/60);
  if(slot===0)assert.ok(actor.attack||world.events.some(e=>e.type==='fire'),`${id}/${key} melee`);
  else if(!e.weapon.chargeSeconds)assert.ok(world.projectiles.length||actor.primaryRemaining>0||world.events.some(e=>e.type==='fire'),`${id}/${key} fire`);
 }
});
test('unapproved weapons and fixed-slot replacement are rejected',()=>{
 const c=structuredClone(armory);c.units.RGM_79.handheldSlots[1]='ZN_120mmMG';assert.throws(()=>compileArmaments(source,c),/not allowed/);
 c.units.RGM_79.allowedWeapons.push('Common_DoubleVulcan_MS');assert.throws(()=>compileArmaments(source,c),/fixed weapons/);
 const fixed=structuredClone(armory);fixed.units.RGM_79.handheldSlots[2]='EF_BeamSprayGun';assert.throws(()=>compileArmaments(source,fixed),/fixed weapon/);
});

