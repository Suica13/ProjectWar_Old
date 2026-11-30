import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
import {initializeWeaponDefaults} from '../public/weapon-import-defaults.js';
import {orderedInventory} from '../public/catalog.js';
import {releaseCatalog} from '../public/editor-model.js';
const a=readArmory(),source=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),data=compileArmaments(source,a);
test('new imports initialize once and manual tuning survives compilation',()=>{
 const entry=structuredClone(a.weapons.EF_100mmMG);delete entry.weapon.balanceTemplate;entry.weapon.tuning.speed=123;
 assert.equal(initializeWeaponDefaults(entry,a.templates.importDefaults),true);assert.equal(entry.weapon.tuning.speed,1800);
 entry.weapon.tuning.speed=987;assert.equal(initializeWeaponDefaults(entry,a.templates.importDefaults),false);assert.equal(entry.weapon.tuning.speed,987);
 const edited=structuredClone(a);edited.weapons.EF_100mmMG.weapon.parameters.speed=987;
 const built=compileArmaments(source,edited);assert.equal(built.roster.RGM_79_G.weapons.find(w=>w.id==='EF_100mmMG').tuning.speed,987);
});
test('publication excludes WIP and inventory sorts released units before WIP',()=>{
 const release=releaseCatalog(data),released=[release,...Object.values(release.roster)];
 assert.ok(released.length>1);for(const m of released)assert.equal(a.units[m.unit.id].wip,false,m.unit.id);
 for(const unitSort of ['stock','cost-up','cost-down','name']){
  let seenWip=false;for(const id of orderedInventory(data,{unitSort})){if(a.units[id].wip)seenWip=true;else assert.equal(seenWip,false,id);}
 }
});
