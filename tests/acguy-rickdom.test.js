import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {World} from '../public/simulation.js';
import {unitData} from '../public/catalog.js';
import {isHoverUnit} from '../public/movement-profile.js';
import {visible} from '../public/skeleton.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('Acguy beam uses main slot three and GM beam spray handling with reduced yellow beam damage',()=>{
 const w=new World(data,false),a=w.add('a',false,1000,1000,'MSM_04'),m=unitData(data,a);
 assert.equal(m.weaponLoadouts.standard.main[2],'ZN_MSM_04_BG');
 assert.ok(!m.weaponLoadouts.standard.secondary.includes('ZN_MSM_04_BG'));
 const actual=m.loadoutLibrary.ZN_MSM_04_BG.weapon,expected=unitData(data,'RGM_79').loadoutLibrary.EF_BeamSprayGun.weapon;
 assert.equal(actual.damageComponents.beam,expected.damageComponents.beam*.75);
 for(const field of ['tuning','heat','energyCost','costIncrement'])assert.deepEqual(actual[field],expected[field],field);
});
test('Rick Dom retains space adaptability and does not inherit Dom hover',()=>{
 const dom=unitData(data,'MS_09').unit,rick=unitData(data,'MS_09R').unit;
 for(const k of ['hp','en','cost'])assert.equal(rick.stats[k],dom.stats[k]);
 assert.deepEqual(rick.stats.adaptability,{ground:50,space:100,water:25,air:10,atmosphere:0});
 assert.ok(isHoverUnit(dom));assert.ok(!isHoverUnit(rick));
 const m=unitData(data,'MS_09R'),layer=m.unit.layers.find(l=>l.name==='Hover');
 assert.equal(visible(layer,{moving:true,hp:100,elevation:0},m,0),false);
 const toggled={...m,unit:{...m.unit,abilities:[{id:'hover_movement'}]}};
 assert.equal(visible(layer,{moving:true,hoverMovement:true,hp:100,elevation:0},toggled,0),true);
});
test('hover skill controls simulated movement flags',()=>{
 for(const id of ['MS_09','MS_09R']){const w=new World(data,false),a=w.add('a',false,1000,1000,id);w.step(1/60);assert.equal(a.hoverMovement,id==='MS_09');}
});
