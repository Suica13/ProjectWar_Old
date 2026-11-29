import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {World} from '../public/simulation.js';
import {unitData,mainSlots,secondarySlots,weaponSlotNumber} from '../public/catalog.js';
import {readArmory} from '../tools/build-armaments.mjs';
import {equipmentFor,validateEquipment} from '../public/editor-model.js';
import {compileArmaments} from '../public/armament-compiler.js';
import {TEAM_CAPACITY,ROOM_CAPACITY} from '../public/room-limits.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('all unit configurations fit five primary and three secondary slots with no action slots',()=>{
 const armory=readArmory();assert.equal(TEAM_CAPACITY,25);assert.equal(ROOM_CAPACITY,50);
 for(const [id,c]of Object.entries(armory.units))for(const kit of c.kits){
  const rows=equipmentFor(armory,id,kit.id);validateEquipment(armory,id,rows);
  const m=unitData(data,{unitId:id,kit:kit.id});
  assert.ok(mainSlots(m,kit.id).length<=5);assert.ok(secondarySlots(m,kit.id).length<=3);
  assert.ok([...mainSlots(m,kit.id),...secondarySlots(m,kit.id)].every(s=>Number.isInteger(s)&&m.weapons[s]?.tuning),id);
  assert.equal(m.weaponLoadouts[kit.id].actions.length,0);
  assert.equal(rows.filter(r=>r.role==='action').length,0);
 }
});
test('Q uses selected tackle secondary and retains tackle collision mechanics',()=>{
 const world=new World(data,false),a=world.add('a',false,500,1600),enemy=world.add('b',false,650,1600);a.angle=0;enemy.team=1;enemy.shield=0;enemy.hp=100000;
 const m=unitData(data,a);a.secondarySlot=secondarySlots(m,a.kit).find(s=>m.weapons[s].actionWeapon);assert.ok(Number.isInteger(a.secondarySlot));
 world.input(a.id,{secondary:true,aim:0});world.step(1/60);assert.equal(a.attack?.skill,true);
 for(let i=0;i<60;i++)world.step(1/60);assert.ok(enemy.hp<100000);assert.equal(a.attack,null);
});
test('Gelgoog and Act Zaku rifles retain yellow projectile and trail across compiled library',()=>{
 for(const m of [data,...Object.values(data.roster)])for(const w of m.weapons)if(/^(ZN_MS_14_BR|ZN_ACT_Zaku_BR)/.test(w.id)){
 assert.match(w.projectile.texture,/Beam_2_Yellow/);assert.match(w.projectile.trail.texture,/Yellow/);assert.equal(w.projectile.trail.color,'#ffe16b');
 }
});

test('saved sparse slots retain their number and an empty configuration cannot fire',()=>{
 const a=readArmory(),c=a.units.RGM_79,kit=c.kits[0].id,rows=equipmentFor(a,'RGM_79',kit);
 const primary=rows.filter(r=>r.role==='primary');primary.at(-1).order=5;
 c.kitEquipment??={};c.kitEquipment[kit]=rows;
 let compiled=compileArmaments(data,a),m=unitData(compiled,{unitId:'RGM_79',kit});
 assert.equal(weaponSlotNumber(m,kit,mainSlots(m,kit).at(-1)),5);
 c.kitEquipment[kit]=[];compiled=compileArmaments(data,a);m=unitData(compiled,{unitId:'RGM_79',kit});
 assert.deepEqual(mainSlots(m,kit),[]);assert.deepEqual(secondarySlots(m,kit),[]);assert.deepEqual(m.skills,[]);
 const world=new World(compiled,false),actor=world.add('empty',false);world.equip(actor,{unit:'RGM_79',kit});world.input(actor.id,{fire:true,secondary:true,skill:true});world.step(1/60);assert.equal(actor.attack,null);
});
