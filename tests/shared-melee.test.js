import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
import {resolveWeaponTemplates} from '../public/weapon-templates.js';
import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {visible,actorLocalPose,transform} from '../public/skeleton.js';
const armory=readArmory(),data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('melee candidates resolve independently and Lv1 is omitted from display names',()=>{
 for(const c of Object.values(armory.units))for(const key of [...Object.values(c.handheldSlots),...Object.values(c.kitMelee)]){
  const e=armory.weapons[key];assert.ok(e,key);if(e.weapon.type==='melee'){assert.ok(e.weapon.level>=1,key);assert.doesNotMatch(e.name||e.weapon.name||'',/\bLv1\b/);}
 }
 assert.ok(Object.values(armory.weapons).some(e=>e.weapon.type==='melee'&&e.weapon.level===2));
});

test('generic melee variants contain real clips, colored effects and visible hand attachments at every strike',()=>{
 const compiled=resolveWeaponTemplates(structuredClone(armory));let checked=0;
 for(const e of Object.values(compiled.weapons).filter(e=>e.sharedMelee)){
  const model={unit:{...data.unit,layers:e.presentation.layers},animations:{...data.animations,...e.presentation.animations},effects:data.effects,weapons:[e.weapon],kitMelee:{},skills:data.skills};const a={hp:100,slot:0,kit:null,clipStart:0,lastShot:[],angle:0};
  for(const [i,stage]of e.weapon.combos.entries()){
   assert.ok(e.presentation.animations[stage.clip],e.id+'/'+stage.clip);a.clip=stage.clip;a.attack={slot:0,comboIndex:i};let pose;try{pose=actorLocalPose(model,a,.3);}catch(err){throw new Error(e.id+'/'+i,{cause:err});}
   const layers=e.presentation.layers.filter(l=>visible(l,a,model));if(e.presentation.layers.length)assert.ok(layers.length,e.id+'/'+i);else assert.match(e.id,/^(CloseCombat|Common_Cqb|GBO2_Common_Kick|MeleeCounter_unarmedTackle)/);
   for(const l of layers)assert.ok(Object.values(transform(model.unit,l,0,pose)).every(Number.isFinite));
   for(const fx of stage.swingEffects){assert.ok(data.effects[fx],fx);if(e.meleeVariant?.color)assert.ok(fx.includes(e.meleeVariant?.color),e.id+'/'+fx);}
   checked++;
  }
 }
 assert.ok(checked>100);
});
test('requested single-hand patterns and native dual-hand patterns are available',()=>{
 for(const family of ['EF_BeamSaber','ZN_HeatHawk','ZN_HeatSaber','ZN_HeatSword'])for(const combo of ['A','F','AF','BF','AFB'])assert.ok(armory.weapons[family+'_'+combo]);
 for(const combo of ['AF','BF','AFB'])assert.ok(armory.weapons['EF_BeamJavelin_'+combo]);
 for(const pattern of ['AALDF','DBDF']){const e=armory.weapons['EF_BeamSaber_Double_'+pattern];assert.ok(e.presentation.layers.some(l=>/^Left(Arm|Weapon)$/.test(l.bone)));assert.ok(e.presentation.layers.some(l=>/^Right(Arm|Weapon)$/.test(l.bone)));}
});

test('ordinary beam sabers use native blue and green sheets and native effect textures',()=>{
 for(const color of ['Blue','Green'])for(const e of Object.values(armory.weapons).filter(e=>e.sharedMelee&&e.id.startsWith('EF_BeamSaber')&&e.meleeVariant?.color===color)){
  for(const l of e.presentation.layers){assert.equal(l.texture,`EF_BeamSaber_${color}.png`);assert.equal(l.hueRotate,undefined);assert.ok(fs.existsSync('public/assets/'+e.presentation.textures[l.texture]));}
  for(const fx of e.weapon.meleeEffects.flat()){assert.ok(data.effects[fx].texture.includes(color));assert.equal(data.effects[fx].hueRotate,undefined);}
 }
});
