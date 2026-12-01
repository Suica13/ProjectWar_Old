import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {execFileSync} from 'node:child_process';
import {applyWeaponParameters,parameterFields} from '../public/weapon-parameters.js';import {weaponGroup} from '../public/editor-weapon-picker.js';import {projectWarAttributes} from '../public/armament-compiler.js';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),root='data/armaments/',aliases=read(root+'aliases.json');
test('duplicate identities migrate to shared weapons while preserving grip adapters',()=>{for(const old of ['ZN_360mmBazooka_Common_Shoot_A','ZN_120mmMG_L']){assert.ok(!fs.existsSync(root+'weapons/'+old+'.json'));assert.ok(fs.existsSync(root+'weapons/'+aliases[old]+'.json'));}assert.equal(aliases.ZN_360mmBazooka_Common_Shoot_A,'ZN_380mmBazooka');assert.ok(fs.existsSync(root+'weapons/ZN_380mmBazooka_Lv2.json'));const p=read(root+'profiles/MS_06F2.json');assert.equal(p.weaponAdapters.ZN_120mmMG_Common_Shoot_A.weapon.clip,'Common_Shoot_A');assert.equal(p.weaponAdapters.ZN_120mmMG_Common_Shoot_A.weapon.damagePerShot,undefined);});
for(const suffix of ['','_Burst3','_Lv2','_Lv2_Burst3'])test('AA HE behavior survives parameter editing '+suffix,()=>{const e=read(root+'weapons/ZN_120mmMG_AntiAir'+suffix+'.json');applyWeaponParameters(e);const w=e.weapon;assert.equal(w.category,'he_machine_gun');assert.equal(weaponGroup(e),'\u9ad8\u7206\u5f39\u673a\u67aa');assert.ok(parameterFields(w.parameters.kind).includes('explosionRadius'));assert.equal(w.nativePayload.ProjectileExplosionRange,40);assert.ok(w.explosionDamage>0);assert.equal(w.fireMode,suffix.includes('Burst3')?'burst':'auto');assert.equal(w.burst.count,suffix.includes('Burst3')?3:1);assert.ok(w.localization.en.name.includes('AA'));});
for(const suffix of ['','_Burst3'])test('short barrel changes names only '+suffix,()=>{const file=root+'weapons/ZN_120mmMGShortVer'+suffix+'.json',now=read(file),before=JSON.parse(execFileSync('git',['show','HEAD:'+file],{encoding:'utf8'}));for(const e of [now,before]){delete e.name;delete e.weapon.name;delete e.weapon.localization;}assert.deepEqual(now,before);});
test('skill selections survive attribute compilation',()=>assert.deepEqual(projectWarAttributes({abilities:[{id:'assault_armor'}]}).abilities,[{id:'assault_armor'}]));

test('120mm single and two-hand variants remain independently selectable with shared balance',async()=>{
 const {readArmory,compileArmaments}=await import('../tools/build-armaments.mjs'),{unitWeaponEntry}=await import('../public/weapon-adapters.js'),armory=readArmory(),source=read('public/assets/rgm79.json');
 for(const id of ['MS_06F','MS_06F2','EMS_10'])armory.units[id].mainWeaponSlots['1']=[...new Set([...(armory.units[id].mainWeaponSlots['1']||[]),...['','_Burst3','_Lv2','_Lv2_Burst3'].flatMap(s=>['ZN_120mmMG'+s,'ZN_120mmMG'+s+'_Common_Shoot_A'])])];
 for(const id of ['MS_06F','MS_06F2','EMS_10']){const c=armory.units[id];for(const key of c.mainWeaponSlots['1']){if(!c.allowedWeapons.includes(key))c.allowedWeapons.push(key);if(!Object.values(c.handheldSlots).includes(key)){const slot=Math.max(...Object.keys({...c.fixedSlots,...c.handheldSlots}).map(Number))+1;c.handheldSlots[slot]=key;}}}
 const runtime=compileArmaments(source,armory);
 for(const suffix of ['','_Burst3','_Lv2','_Lv2_Burst3']){
  const two='ZN_120mmMG'+suffix,single=two+'_Common_Shoot_A';assert.equal(armory.aliases[single],undefined);
  for(const id of ['MS_06F','MS_06F2','EMS_10']){
   const a=unitWeaponEntry(armory,single,id),b=unitWeaponEntry(armory,two,id);assert.equal(a.weapon.clip,'Common_Shoot_A');assert.equal(b.weapon.clip,'Common_Shoot_Two_Handed_A');assert.ok(a.presentation.animations[a.weapon.clip]);assert.ok(b.presentation.animations[b.weapon.clip]);
   for(const field of ['parameters','damageComponents','burst','magazine','recovery'])assert.deepEqual(a.weapon[field],b.weapon[field],field);
   const model=runtime.roster[id];assert.match(model.loadoutLibrary[single].weapon.clip,/^Common_Shoot_A(?:__|$)/);assert.match(model.loadoutLibrary[two].weapon.clip,/^Common_Shoot_Two_Handed_A(?:__|$)/);
  }
 }
 assert.ok(JSON.stringify(armory.units.MS_06F2).includes('ZN_120mmMG_Lv2_Common_Shoot_A'));
});
