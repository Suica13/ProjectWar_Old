import {withEquippedTackle} from './tackle-fixture.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {unitRadarRatings} from '../public/unit-radar.js';import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {loadoutSpec} from '../public/weapon-loadout.js';import {readArmory} from '../tools/build-armaments.mjs';import {validateEquipment} from '../public/editor-model.js';
const data=withEquippedTackle();
test('Gundam scores one third and triple the same performance scores 100 on all axes',()=>{
 const g=data.roster.RX_78_2.unit;assert.deepEqual(unitRadarRatings(g,g),[33,33,33,33,33,33]);const t=structuredClone(g);t.stats.hp*=3;t.shield.hp*=3;t.stats.en*=3;for(const k of ['moveSpeed','boostSpeed','moveRotateSpeed'])t.mobility[k]*=3;for(const k of ['shooting','beam','shell','melee'])t.attackBonuses[k]=(100+(g.attackBonuses[k]||0))*3-100;for(const d of Object.values(t.defenses)){d.percent*=3;d.flat*=3;}t.boostCapacity*=3;t.duel.boostRecoverSpeed*=3;assert.deepEqual(unitRadarRatings(t,g),[100,100,100,100,100,100]);
});
test('all migrated loadouts are valid and tackle no longer occupies an automatic action slot',()=>{
 const a=readArmory();for(const c of Object.values(a.units)){assert.ok(!c.actions.some(k=>k.startsWith('Common_Push')),c.unit);for(const rows of Object.values(c.kitEquipment||{})){validateEquipment(a,c.unit,rows);for(const r of rows)if(r.key.startsWith('Common_Push'))assert.equal(r.role,'primary');}}
 for(const m of [data,...Object.values(data.roster)])for(const kit of Object.keys(m.weaponLoadouts||{}))assert.ok(loadoutSpec(m,kit),m.unit.id+'/'+kit);
});
test('primary attack activates equipped tackle, consumes heat and can be removed',()=>{
 const world=new World(data,false),p=world.add('p',false,1000,1000,'RGM_79');world.equip(p,{unit:'RGM_79',kit:p.kit});let m=unitData(data,p);const slot=m.kitMainSlots[p.kit].find(i=>m.weapons[i].actionWeapon);assert.ok(slot!==undefined);p.slot=slot;p.input.slot=slot;world.input(p.id,{slot,fire:true,aim:0});world.step(1/60);assert.ok(p.attack?.skill);assert.equal(p.clip,'Common_Push_A');assert.ok(p.overheated);
 const base=unitData(data,'RGM_79'),spec=loadoutSpec(base,p.kit),index=spec.keys.findIndex(k=>base.loadoutLibrary[k].weapon.actionWeapon);assert.ok(base.loadoutLibrary[spec.keys[index]].replaceable);
});
test('not equipping or selecting tackle cannot activate a universal attack',()=>{
 const world=new World(data,false),p=world.add('p',false,1000,1000,'RGM_79');world.equip(p,{unit:'RGM_79',kit:p.kit});const m=unitData(data,p);p.slot=m.kitMainSlots[p.kit].find(i=>!m.weapons[i].actionWeapon);p.input.slot=p.slot;p.skillPending=true;world.step(1/60);assert.equal(p.attack,null);
});
