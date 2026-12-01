import {withEquippedTackle} from './tackle-fixture.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {World} from '../public/simulation.js';import {unitData,secondarySlots,weaponEnergyBlocked} from '../public/catalog.js';
const data=withEquippedTackle();
test('legacy skill input cannot tackle; selected primary can and is red while overheated',()=>{
 const w=new World(data,false),a=w.add('a',false,500,1600),m=unitData(data,a);const slot=m.kitMainSlots[a.kit].find(s=>m.weapons[s].actionWeapon);
 w.input(a.id,{skill:true});w.step(1/60);assert.equal(a.attack,null);
 a.slot=slot;a.input.slot=slot;w.input(a.id,{slot,fire:true});w.step(1/60);assert.equal(a.attack?.skill,true);assert.equal(a.overheated,true);assert.equal(weaponEnergyBlocked(a,m.weapons[slot],slot),true);
 a.overheated=false;assert.equal(weaponEnergyBlocked(a,m.weapons[slot],slot),false);
});
