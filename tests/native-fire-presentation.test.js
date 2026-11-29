import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory} from '../tools/build-armaments.mjs';import {resolveWeaponTemplates} from '../public/weapon-templates.js';import {initializeWeaponDefaults} from '../public/weapon-import-defaults.js';
const report=JSON.parse(fs.readFileSync('data/native-fire-presentation.json')),armory=resolveWeaponTemplates(readArmory());
test('all audited ranged weapons retain their native firing sound after template compilation',()=>{
 assert.equal(report.unresolved.length,0);assert.ok(report.checked>=284);
 for(const[key,native]of Object.entries(report.weapons)){
  const w=armory.weapons[armory.aliases?.[key]||key].weapon;assert.deepEqual(w.sound||null,native.sound,key);
  if(w.sound)assert.ok(fs.existsSync('public/assets/'+w.sound.file.replace('../../','')),key);
 }
});
test('beam guns use the small native projectile, beam rifles retain their own projectile',()=>{
 for(const key of report.smallBeams)assert.equal(armory.weapons[armory.aliases?.[key]||key].weapon.projectile.texture,'../../projectiles/Beam_1.png',key);
 assert.equal(armory.weapons.EF_GroundTypeBeamRifle.weapon.projectile.texture,'../../projectiles/Beam_2.png');
});
test('fresh template imports preserve native sound and small beam texture without changing template numbers',()=>{
 const entry={mountType:'handheld',weapon:{id:'test',type:'beam',category:'beam_gun',sound:{file:'native.ogg',volume:.6},projectile:{texture:'small.png'},tuning:{speed:123}}};
 const defaults={fields:['sound','projectile','tuning'],weapons:{EF_GroundTypeBeamRifle:{sound:{file:'wrong.ogg'},projectile:{texture:'rifle.png',scale:1},tuning:{speed:456}}}};
 assert.ok(initializeWeaponDefaults(entry,defaults));assert.deepEqual(entry.weapon.sound,{file:'native.ogg',volume:.6});assert.equal(entry.weapon.projectile.texture,'small.png');assert.equal(entry.weapon.tuning.speed,456);
});
