
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';import {equipmentFor,weaponUsers,releaseCatalog} from '../public/editor-model.js';import {unitData} from '../public/catalog.js';import {randomBot} from '../public/ai.js';
const source=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),a=readArmory();
test('equipment editor changes shared damage, hotkey ordering, secondary roles and removals',()=>{
 const copy=structuredClone(a),c=copy.units.RGM_79,kit='beam_spray',rows=equipmentFor(copy,'RGM_79',kit);c.kitEquipment={[kit]:rows};
 const gun=rows.find(r=>r.key==='EF_BeamSprayGun');assert.ok(gun);gun.role='secondary';gun.order=2;rows.splice(rows.findIndex(r=>r.role==='action'),1);
 copy.weapons[gun.key].weapon.damagePerShot=2222;const built=compileArmaments(source,copy),model=unitData(built,{unitId:'RGM_79',kit});assert.deepEqual(model.kitMainSlots[kit],[0]);assert.ok(model.kitSecondarySlots[kit].includes(1));assert.equal(model.weapons[1].damagePerShot,2222);assert.deepEqual(model.skills,[]);assert.ok(weaponUsers(copy,gun.key).some(u=>u.id==='RGM_79'));
});
test('equipment editor adds foreign handheld weapon with presentation and honors custom magazine',()=>{
 const copy=structuredClone(a),c=copy.units.RGM_79,kit='beam_spray',rows=equipmentFor(copy,'RGM_79',kit),key=Object.keys(copy.weapons).find(k=>copy.weapons[k].sourceUnit==='MS_06F'&&copy.weapons[k].mountType==='handheld'&&copy.weapons[k].weapon.category==='machine_gun');
 rows.push({key,role:'primary',order:3});c.kitEquipment={[kit]:rows};copy.weapons[key].weapon.editorOverrides={'tuning.magazine':77};const built=compileArmaments(source,copy),slot=built.kitMainSlots[kit][2];assert.equal(built.weapons[slot].id,copy.weapons[key].weapon.id);assert.equal(built.weapons[slot].tuning.magazine,77);assert.ok(built.unit.layers.some(l=>l.name.startsWith('Armory_')));
});
test('WIP removes units from publication including default unit and AI selection',()=>{
 const copy=structuredClone(source);copy.roster.RX_77_2.unit.wip=false;copy.unit.wip=true;for(const id of ['MS_06F','RGM_79_G','MS_09'])copy.roster[id].unit.wip=true;const released=releaseCatalog(copy);assert.notEqual(released.unit.id,'RGM_79');assert.ok(!released.roster.RGM_79);assert.ok(!released.roster.MS_09);assert.equal(randomBot(released,1).loadout.unit,released.unit.id);assert.equal(copy.unit.wip,true);
 for(const m of [copy,...Object.values(copy.roster)])m.unit.wip=true;assert.throws(()=>releaseCatalog(copy),/all units are WIP/);
});
test('invalid equipment ordering and foreign fixed weapons cannot be saved',()=>{
 const copy=structuredClone(a),c=copy.units.RGM_79,rows=equipmentFor(copy,'RGM_79','beam_spray');c.kitEquipment={beam_spray:rows};rows[1].order=1;assert.throws(()=>compileArmaments(source,copy),/Duplicate equipment order/);rows[1].order=2;rows.push({key:copy.units.MS_09.fixedSlots[2],role:'secondary',order:2});assert.throws(()=>compileArmaments(source,copy),/Fixed weapon/);
});
