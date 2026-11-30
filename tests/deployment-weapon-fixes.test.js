import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory} from '../tools/build-armaments.mjs';import {resolveWeaponTemplates} from '../public/weapon-templates.js';
const a=resolveWeaponTemplates(readArmory());
test('bazooka and cannon balance survives compilation',()=>{
 const bazooka=a.weapons.ZN_380mmBazooka.weapon,cannon=a.weapons.EF_180mmCannon.weapon,shoulder=a.weapons.Common_DoubleCannon.weapon;
 assert.equal(bazooka.tuning.interval,1.5);assert.equal(cannon.tuning.interval,1.5);assert.equal(shoulder.tuning.interval,2.5);
 assert.ok(Math.abs(cannon.tuning.lifetime-2.092633928571429*1.5)<1e-8);assert.equal(shoulder.tuning.lifetime,3.375);
 assert.equal(cannon.explosionDp,468.75);assert.equal(shoulder.explosionDp,262.5);assert.equal(shoulder.explosionDamage,7500);
});
test('handheld weapons retain a timed draw animation',()=>{for(const e of Object.values(a.weapons)){if(e.mountType!=='handheld'||e.weapon.placeholder||!e.presentation.layers.some(l=>/Arm|Hand/i.test(l.parent||l.bone||'')))continue;assert.notEqual(e.weapon.switchAnimation,false,e.id);assert.ok(e.weapon.tuning.switchTime>0,e.id);}});
test('Gelgoog shield uses a broad frontal plate',()=>{const d=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),layer=d.roster.MS_14A.unit.layers.find(l=>l.visibleWhen?.shieldVisible);assert.equal(layer.shieldHitbox.width,62);assert.equal(layer.shieldHitbox.length,14);});
