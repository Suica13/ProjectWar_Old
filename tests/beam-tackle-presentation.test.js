import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory} from '../tools/build-armaments.mjs';import {resolveWeaponTemplates} from '../public/weapon-templates.js';import {eventEffects} from '../public/effects.js';import {beamMelee} from '../public/melee-blade.js';
const a=resolveWeaponTemplates(readArmory()),data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('all default units and presets omit tackles while both levels remain editable',()=>{
 assert.deepEqual(Object.keys(a.weapons).filter(k=>/^Common_Push/.test(k)).sort(),['Common_Push_A','Common_Push_A_Lv2']);
 for(const [id,c]of Object.entries(a.units))assert.ok(!JSON.stringify(c).includes('Common_Push'),id);
 for(const m of [data,...Object.values(data.roster)])assert.ok(![...m.weapons,...m.skills].some(w=>/^Common_Push/.test(w.id)),m.unit.id);
 assert.equal(a.weapons.Common_Push_A_Lv2.weapon.damagePerShot,6500);
});
test('yellow projectile weapons emit yellow muzzle and impact effects after compilation',()=>{
 let count=0;for(const m of [data,...Object.values(data.roster)])for(const w of m.weapons)if(w.type==='beam'&&/Yellow/i.test(w.projectile?.texture||'')){
 count++;assert.deepEqual(w.muzzleEffects,['Beam_Fire_1_Yellow'],w.id);assert.equal(w.hitEffect,'Beam_Hit_2_Yellow',w.id);
 }assert.ok(count>0);for(const key of ['Beam_Fire_1_Yellow','Beam_Hit_2_Yellow'])assert.ok(data.effects[key]);
});
test('beam swings no longer emit MOD overlays, physical melee retains its effects',()=>{
 let count=0;for(const m of [data,...Object.values(data.roster)])for(const [slot,w]of m.weapons.entries())if(beamMelee(w)){
 count++;for(const type of ['fire','meleeStart'])assert.deepEqual(eventEffects(data,{type,unitId:m.unit.id,slot}),[],w.id);
 }assert.ok(count>10);
 const m=structuredClone(data);m.weapons=[{combos:[{swingEffects:['physical']}],damageComponents:{melee:100}}];
 assert.deepEqual(eventEffects(m,{type:'fire',slot:0}),['physical']);
});
