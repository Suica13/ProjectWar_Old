import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {previewActor} from '../public/unit-preview.js';import {unitData,kitSlot} from '../public/catalog.js';import {visible} from '../public/skeleton.js';import {readArmory} from '../tools/build-armaments.mjs';import {resolveWeaponTemplates} from '../public/weapon-templates.js';import {WEAPON_TEMPLATE_CATALOG} from '../public/weapon-template-catalog.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),armory=readArmory();
test('unit and formation previews use each selected kit and show its held weapon',()=>{
 let checked=0;for(const base of [data,...Object.values(data.roster)])for(const kit of base.unit.weaponKits){
 const profile={unit:base.unit.id,kit:base.unit.weaponKits[0].id,loadouts:{}};const a=previewActor(data,profile,base.unit.id,kit.id),model=unitData(data,a),w=model.weapons[a.slot];assert.equal(a.slot,kitSlot(model,kit.id));assert.equal(a.kit,kit.id);
 const layers=model.unit.layers.filter(l=>l.visibleWhen?.heldWeapon===w.id||Array.isArray(l.visibleWhen?.heldWeapon)&&l.visibleWhen.heldWeapon.includes(w.id));
 if(layers.length){const held=layers.filter(l=>visible(l,a,model,0));assert.ok(held.length,base.unit.id+'/'+kit.id+'/'+w.id);for(const l of held){const p=model.unit.materials.textures[l.texture];assert.ok(p,l.texture);assert.ok(fs.existsSync('public/assets/'+(p.startsWith('@/')?p.slice(2):'units/'+base.unit.id+'/'+p)),base.unit.id+'/'+l.texture);}checked++;}
 }assert.ok(checked>100);
});
test('every portable weapon library layer has a real texture, including unequipped variants',()=>{
 for(const e of Object.values(armory.weapons).filter(e=>e.mountType==='handheld'))for(const l of e.presentation.layers){assert.ok(e.presentation.textures[l.texture],e.id+'/'+l.texture);assert.ok(fs.existsSync('public/assets/'+e.presentation.textures[l.texture]),e.id+'/'+l.texture);}
});
test('all existing weapons resolve to an explicitly named behavior template',()=>{
 const a=resolveWeaponTemplates(structuredClone(armory));for(const e of Object.values(a.weapons)){assert.ok(e.weapon.template,e.id);assert.ok(WEAPON_TEMPLATE_CATALOG[e.weapon.template]||a.templates[e.weapon.template],e.id+'/'+e.weapon.template);}
 assert.equal(a.weapons.EF_HypeBazooka.weapon.template,'bazooka_single');assert.equal(a.weapons.EF_HypeBazooka_Double.weapon.template,'bazooka_volley');
});
