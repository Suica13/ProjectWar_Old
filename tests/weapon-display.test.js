import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {unitData,mainSlots} from '../public/catalog.js';import {visible,weaponDisplayIndex,actorLocalPose,transform} from '../public/skeleton.js';import {readArmory} from '../tools/build-armaments.mjs';import {meleeDisplayIndices} from '../tools/weapon-templates.mjs';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),armory=readArmory();
function setup(id,kit){const world=new World(data,false),a=world.add('a',false,1000,1000,id);world.equip(a,{unit:id,kit});return{world,a,m:unitData(data,a)};}
test('Pale Rider switches between held 180mm cannon and stowed backpack with its native special index',()=>{
 const{world,a,m}=setup('RX_80PR_GroundType','kit_0'),slot=m.weapons.findIndex(w=>w.id==='EF_180mmCannon_PR'),held=m.unit.layers.find(l=>l.name==='EF_180mmCannon_PR'),back=m.unit.layers.find(l=>l.name==='Backpack_180mmCannon');assert.ok(mainSlots(m,a.kit).includes(slot));assert.equal(visible(held,a,m),false);assert.equal(visible(back,a,m),true);
 world.input(a.id,{slot});for(let i=0;i<90;i++)world.step(1/60);assert.equal(a.slot,slot);assert.equal(weaponDisplayIndex(a,m),2);assert.equal(visible(held,a,m),true);assert.equal(visible(back,a,m),false);assert.equal(visible(m.unit.layers.find(l=>l.name==='EF_90mmMG'),a,m),false);
 world.input(a.id,{slot:1});for(let i=0;i<90;i++)world.step(1/60);assert.equal(visible(held,a,m),false);assert.equal(visible(back,a,m),true);
});
test('Efreet first slash and return slash use native mirrored blade layers',()=>{
 const{a,m}=setup('MS_08TX','kit_0');a.slot=0;const idle=m.unit.layers.find(l=>l.name==='ZN_HeatSword_AF'),flipped=m.unit.layers.find(l=>l.name==='ZN_HeatSword_AF_Step2');assert.equal(visible(idle,a,m),true);
 for(const [comboIndex,index,layer,scaleX] of [[0,11,flipped,1],[1,1,idle,-1]]){a.attack={slot:0,comboIndex};assert.equal(weaponDisplayIndex(a,m),index);assert.equal(visible(layer,a,m),true);assert.equal(visible(layer===idle?flipped:idle,a,m),false);assert.equal(layer.scaleX,scaleX);const pose=actorLocalPose(m,a,.2);assert.ok(Object.values(transform(m.unit,layer,0,pose)).every(Number.isFinite));}
});
test('all handheld native display variants are included and retain source geometry',()=>{
 let weapons=0;for(const e of Object.values(armory.weapons)){if(!armory.profiles[e.sourceUnit]||e.mountType!=='handheld'||e.sharedTextureVariant||e.libraryVariant?.upgradeOf)continue;const p=armory.profiles[e.sourceUnit],indices=new Set([e.weapon.displayIndex??(e.weapon.type==='melee'?1:0),...meleeDisplayIndices(e.weapon)]),textures=new Set(Object.keys(e.presentation.textures));
 for(const native of p.layers.filter(l=>textures.has(l.texture)&&indices.has(l.visibleWhen?.weaponDisplayIndex))){const actual=e.presentation.layers.find(l=>l.name===native.name);assert.ok(actual,e.id+'/'+native.name);for(const key of ['bone','offset','rotation','scale','scaleX','scaleY','frames'])assert.deepEqual(actual[key],native[key],e.id+'/'+native.name+'/'+key);}weapons++;}assert.ok(weapons>100);
});
test('all native melee stages preserve their own display index after template compilation',()=>{for(const m of [data,...Object.values(data.roster)])for(const w of [m.weapons[0],...Object.values(m.kitMelee||{})]){const expected=meleeDisplayIndices(w);for(const[i,stage]of(w.combos||[]).entries())assert.equal(stage.displayIndex,expected[i]??w.displayIndex??1,m.unit.id+'/'+w.id+'/'+i);}});

test('commander Zaku Panzerfaust uses loaded index instead of the final spent-tube index',()=>{const{a,m}=setup('MS_06F2_Commander','kit_2');a.slot=m.weapons.findIndex(w=>w.id==='ZN_Panzerfaust');assert.equal(weaponDisplayIndex(a,m),3);assert.equal(visible(m.unit.layers.find(l=>l.name==='ZN_Panzerfaust'),a,m),true);assert.equal(visible(m.unit.layers.find(l=>l.name==='ZN_Panzerfaust_Used'),a,m),false);});

test('all configured main weapons remain visible both at rest and in their first attack stage',()=>{
 let checked=0;for(const base of [data,...Object.values(data.roster)])for(const kit of base.unit.weaponKits){const{a,m}=setup(base.unit.id,kit.id);for(const slot of mainSlots(m,kit.id)){a.slot=slot;const w=m.weapons[slot];if(w.disabled)continue;const layers=m.unit.layers.filter(l=>l.visibleWhen?.heldWeapon===w.id||Array.isArray(l.visibleWhen?.heldWeapon)&&l.visibleWhen.heldWeapon.includes(w.id));if(!layers.length)continue;for(const attack of [false,true]){a.attack=attack?{slot,comboIndex:0}:null;assert.ok(layers.some(l=>visible(l,a,m,1)),base.unit.id+'/'+kit.id+'/'+w.id+'/'+attack);checked++;}}}assert.ok(checked>=514);
});
