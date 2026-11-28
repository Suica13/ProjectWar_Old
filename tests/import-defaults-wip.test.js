import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
import {initializeWeaponDefaults} from '../public/weapon-import-defaults.js';
import {orderedInventory} from '../public/catalog.js';
import {releaseCatalog} from '../public/editor-model.js';
const a=readArmory(),source=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),data=compileArmaments(source,a);
test('every initialized weapon matches the selected reference data',()=>{
 let count=0;
 for(const e of Object.values(a.weapons)){const w=e.weapon,base=a.templates.importDefaults.weapons[w.balanceTemplate];if(!base)continue;count++;
 for(const k of a.templates.importDefaults.fields){const expected=structuredClone(base[k]);
 if(k==='projectile'&&w.projectile.wireSeconds)expected.wireSeconds=w.projectile.wireSeconds;
 if(k==='tuning'&&e.mountType==='fixed')expected.switchTime=.1;
 if(k==='projectile'&&e.mountType==='fixed'&&w.category==='cannon'&&w.type!=='beam')expected.groundTarget=true;
 assert.deepEqual(w[k],expected,e.id+'/'+k);}
 }assert.equal(count,246);
});
test('new imports initialize once and manual tuning survives compilation',()=>{
 const entry=structuredClone(a.weapons.EF_100mmMG);delete entry.weapon.balanceTemplate;entry.weapon.tuning.speed=123;
 assert.equal(initializeWeaponDefaults(entry,a.templates.importDefaults),true);assert.equal(entry.weapon.tuning.speed,1800);
 entry.weapon.tuning.speed=987;assert.equal(initializeWeaponDefaults(entry,a.templates.importDefaults),false);assert.equal(entry.weapon.tuning.speed,987);
 const edited=structuredClone(a);edited.weapons.EF_100mmMG.weapon.tuning.speed=987;
 const built=compileArmaments(source,edited);assert.equal(built.roster.RGM_79_G.weapons.find(w=>w.id==='EF_100mmMG').tuning.speed,987);
});
test('only ground GM is released and WIP always sorts after it',()=>{
 const release=releaseCatalog(data);assert.equal(release.unit.id,'RGM_79_G');assert.equal(Object.keys(release.roster).length,0);
 assert.equal(Object.values(a.units).filter(u=>!u.wip).length,1);
 for(const unitSort of ['stock','cost-up','cost-down','name'])assert.equal(orderedInventory(data,{unitSort})[0],'RGM_79_G');
});
