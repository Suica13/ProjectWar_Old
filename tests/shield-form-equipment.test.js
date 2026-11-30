import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
import {unitData,mainSlots,secondarySlots} from '../public/catalog.js';
import {loadoutSpec,replaceShield,replaceMainWeapon} from '../public/weapon-loadout.js';
import {World} from '../public/simulation.js';
import {shieldBoxes} from '../public/shield-hitbox.js';
import {saveFormEquipment,restoreFormEquipment} from '../public/transform-equipment.js';
const source=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('shield can be unequipped, persisted and restored without altering primary weapons',()=>{
 const base=unitData(source,'RGM_79'),kit=base.unit.defaultWeaponKit,spec=loadoutSpec(base,kit),empty=replaceShield(base,kit,null);
 assert.equal(loadoutSpec(base,empty).shield,null);assert.deepEqual(loadoutSpec(base,empty).keys,spec.keys);
 const w=new World(source,false),a=w.add('a',false,1500,1500);w.equip(a,{unit:'RGM_79',kit:empty});
 assert.equal(a.shield,0);assert.equal(unitData(source,a).unit.shield.hp,0);assert.deepEqual(shieldBoxes(unitData(source,a),a,0),[]);
 const full=replaceShield(base,empty,spec.shield);w.equip(a,{unit:'RGM_79',kit:full});assert.equal(a.shield,base.shieldLibrary[spec.shield].hp);assert.ok(shieldBoxes(unitData(source,a),a,0).length);
 assert.throws(()=>replaceShield(base,kit,'invalid'));
 const replaced=replaceMainWeapon(base,empty,0,spec.keys[0]);assert.equal(loadoutSpec(base,replaced).shield,null);
});
test('shared shield catalogs survive partial editor data and independent candidates compile',()=>{
 const a=readArmory();delete a.shields;const recovered=compileArmaments(source,a);assert.equal(recovered.unit.shield.id,source.unit.shield.id);
 const armory=readArmory(),c=armory.units.RGM_79,alternate=Object.keys(armory.shields).find(k=>k!==c.shieldId);
 c.shieldCandidates=[c.shieldId,alternate];c.defaultShield=null;
 const built=compileArmaments(source,armory),base=unitData(built,'RGM_79'),kit=base.unit.defaultWeaponKit;
 assert.equal(loadoutSpec(base,kit).shield,null);const token=replaceShield(base,kit,alternate),model=unitData(built,{unitId:'RGM_79',kit:token});
 assert.equal(model.unit.shield.id,alternate);assert.ok(model.unit.materials.textures['Shield_'+alternate]);
});
test('transformation preserves separate selections and shares ammo, heat and cooldown by weapon identity',()=>{
 for(const id of ['MS_06V','RTX_440','RX_75R','YMT_05']){
  const w=new World(source,false),a=w.add('a',false,1500,1500,id);w.equip(a,{unit:id});
  const normal=unitData(source,a),normalMain=mainSlots(normal,a.kit);a.slot=a.input.slot=normalMain.at(-1);
  const shared=secondarySlots(normal,a.kit).find(s=>!normal.weapons[s].actionWeapon),name=normal.weapons[shared].id;
  a.ammo[shared]=2;a.weaponHeat[shared]=37;a.weaponReady[shared]=20;a.secondarySlot=shared;
  saveFormEquipment(a,normal);a.transformed=true;const form=unitData(source,a);restoreFormEquipment(a,form);
  const slot=form.weapons.findIndex(x=>x.id===name);assert.ok(slot>=0);assert.equal(a.ammo[slot],2);assert.equal(a.weaponHeat[slot],37);assert.equal(a.weaponReady[slot],20);
  const formSlots=[...mainSlots(form,a.kit),...secondarySlots(form,a.kit)];assert.ok(formSlots.length);assert.ok(formSlots.includes(slot));
  a.ammo[slot]=1;saveFormEquipment(a,form);a.transformed=false;restoreFormEquipment(a,normal);
  assert.equal(a.slot,normalMain.at(-1));assert.equal(a.secondarySlot,shared);assert.equal(a.ammo[shared],1);assert.equal(a.weaponHeat[shared],37);assert.equal(a.weaponReady[shared],20);
  w.equip(a,{unit:id});assert.deepEqual(a.sharedWeaponState,{});assert.deepEqual(a.formSelections,{});
 }
});
