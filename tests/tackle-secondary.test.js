import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {World} from '../public/simulation.js';import {unitData,secondarySlots,weaponEnergyBlocked} from '../public/catalog.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('legacy skill input cannot tackle; selected secondary can and is red while overheated',()=>{
 const w=new World(data,false),a=w.add('a',false,500,1600),m=unitData(data,a);a.secondarySlot=secondarySlots(m,a.kit).find(s=>m.weapons[s].actionWeapon);
 w.input(a.id,{skill:true});w.step(1/60);assert.equal(a.attack,null);
 w.input(a.id,{secondary:true});w.step(1/60);assert.equal(a.attack?.skill,true);assert.equal(a.overheated,true);assert.equal(weaponEnergyBlocked(a,m.weapons[a.secondarySlot],a.secondarySlot),true);
 a.overheated=false;assert.equal(weaponEnergyBlocked(a,m.weapons[a.secondarySlot],a.secondarySlot),false);
});
