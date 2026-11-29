import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
import {weaponGroup} from '../public/editor-weapon-picker.js';
import {parameterKind,parameterFields,weaponParameters,applyWeaponParameters} from '../public/weapon-parameters.js';
test('hand grenades have a separate picker category and single throw schema',()=>{
 const a=readArmory();for(const e of Object.values(a.weapons).filter(e=>/^Common_Grenade_/.test(e.weapon.id))){
 assert.equal(weaponGroup(e),'手雷');assert.equal(parameterKind(e),'grenade');
 const fields=parameterFields('grenade');assert.ok(fields.includes('explosionRadius'));assert.ok(fields.includes('explosionDamage'));assert.ok(!fields.includes('burstInterval'));assert.ok(!fields.includes('count'));
 e.weapon.parameters={...weaponParameters(e),kind:'arm_grenade'};assert.equal(weaponParameters(e).kind,'grenade');applyWeaponParameters(e);
 assert.equal(e.weapon.category,'grenade');assert.equal(e.weapon.fireMode,'semi');assert.equal(e.weapon.burst.count,1);assert.equal(e.weapon.projectile.groundTarget,true);
 }
 assert.equal(parameterKind(a.weapons.Common_ArmGL),'arm_grenade');assert.notEqual(weaponGroup(a.weapons.Common_ArmGL),'手雷');
});
test('compiled grenade preserves throw release and ground target behavior',()=>{
 const source=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),compiled=compileArmaments(source,readArmory());
 for(const m of [compiled,...Object.values(compiled.roster)])for(const w of m.weapons)if(/^Common_Grenade_/.test(w.id)){
 assert.equal(w.category,'grenade');assert.equal(w.projectile.groundTarget,true);assert.ok(w.throwRelease>0);assert.equal(w.secondaryWindup,w.throwRelease);assert.equal(w.burst.count,1);
 }
});
