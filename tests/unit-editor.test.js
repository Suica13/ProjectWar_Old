import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
import {validateEquipment,weaponUsers,releaseCatalog} from '../public/editor-model.js';
import {unitData,mainSlots,secondarySlots} from '../public/catalog.js';import {randomBot} from '../public/ai.js';
const source=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),armory=readArmory();
function fixture(rows){const a=structuredClone(armory),c=a.units.RGM_79;c.acquisitionPreset=null;c.aiPresets=[];c.kitEquipment.beam_spray=rows;return a;}
test('editor moves a weapon to secondary and shared damage reaches the equipped model',()=>{
 const a=fixture([{key:'EF_BeamSaber_A',role:'primary',order:1},{key:'EF_BeamSprayGun',role:'secondary',order:1}]);
 const w=a.weapons.EF_BeamSprayGun.weapon;w.editorOverrides={...w.editorOverrides,damagePerShot:2222,'damageComponents.beam':2222};
 const built=compileArmaments(source,a),m=unitData(built,{unitId:'RGM_79',kit:'beam_spray'});
 assert.equal(mainSlots(m,'beam_spray').length,1);const slot=secondarySlots(m,'beam_spray').find(s=>m.weapons[s].id==='EF_BeamSprayGun');assert.ok(slot!=null);assert.equal(m.weapons[slot].damagePerShot,2222);assert.equal(m.skills.length,0);assert.ok(weaponUsers(a,'EF_BeamSprayGun').some(u=>u.id==='RGM_79'));
});
test('editor equips foreign handheld art and preserves the editable magazine parameter',()=>{
 const key='ZN_120mmMG',a=fixture([{key:'EF_BeamSaber_A',role:'primary',order:1},{key,role:'primary',order:2}]);
 a.weapons[key].weapon.parameters={...a.weapons[key].weapon.parameters,magazine:77};
 const built=compileArmaments(source,a),m=unitData(built,{unitId:'RGM_79',kit:'beam_spray'}),slot=mainSlots(m,'beam_spray')[1];assert.equal(m.weapons[slot].id,key);assert.equal(m.weapons[slot].tuning.magazine,77);assert.ok(m.unit.layers.some(l=>l.name.startsWith('Armory_'+key)));
});
test('publication and AI exclude WIP without assuming a single released model',()=>{
 const copy=structuredClone(source);copy.unit.wip=true;copy.roster.MS_09.unit.wip=true;copy.roster.RX_77_2.unit.wip=false;const released=releaseCatalog(copy);
 for(const m of [released,...Object.values(released.roster)])assert.notEqual(m.unit.wip,true);
 for(let i=0;i<20;i++){const id=randomBot(released,i).loadout.unit;assert.notEqual(unitData(released,id).unit.wip,true);}
 for(const m of [copy,...Object.values(copy.roster)])m.unit.wip=true;assert.throws(()=>releaseCatalog(copy),/all units are WIP/);
});
test('editor rejects duplicate orders and allows detachable fixed ranged armaments',()=>{
 const rows=[{key:'EF_BeamSaber_A',role:'primary',order:1},{key:'EF_BeamSprayGun',role:'primary',order:1}];assert.throws(()=>validateEquipment(armory,'RGM_79',rows),/Duplicate equipment order/);
 rows[1]={key:'Common_DoubleVulcan_MS',role:'primary',order:2};assert.doesNotThrow(()=>validateEquipment(armory,'RGM_79',rows));
 rows.push({key:'Common_Push_A',role:'primary',order:3});assert.throws(()=>validateEquipment(armory,'RGM_79',rows),/secondary slot/);
});
