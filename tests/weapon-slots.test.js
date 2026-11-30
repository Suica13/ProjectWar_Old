import {visible} from '../public/skeleton.js';
﻿import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {unitData,loadoutCost,normalizeLoadout,mainSlots,formationLoadouts} from '../public/catalog.js';import {loadoutSpec,replaceMainWeapon,replacementKeys} from '../public/weapon-loadout.js';import {World} from '../public/simulation.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json','utf8'));
test('all legacy kits migrate into valid weapon selections with independent cost',()=>{for(const m of [data,...Object.values(data.roster)])for(const kit of m.unit.weaponKits){const spec=loadoutSpec(m,kit.id);assert.ok(spec,m.unit.id+'/'+kit.id);const keys=[...spec.keys,...spec.defaults.secondary,...spec.defaults.actions];assert.equal(loadoutCost(data,m.unit.id,kit.id),m.unit.stats.cost+(m.shieldLibrary[spec.shield]?.costIncrement||0)+keys.reduce((s,k)=>s+(m.loadoutLibrary[k].weapon.costIncrement||0),0));}});
test('replacement changes only the configured main slot and rejects unlisted candidates',()=>{
 const token='beam_spray',spec=loadoutSpec(data,token);let choice;
 for(let i=0;i<spec.keys.length;i++)for(const key of replacementKeys(data,spec.keys[i],i))if(!spec.keys.includes(key)){choice={i,key};break;}
 assert.ok(choice);const {i,key}=choice,k=replaceMainWeapon(data,token,i,key),after=loadoutSpec(data,k);
 assert.deepEqual(after.keys,spec.keys.map((v,index)=>index===i?key:v));assert.throws(()=>replaceMainWeapon(data,k,i,'foreign'));
 assert.equal(normalizeLoadout(data,{unit:'RGM_79',kit:k}).kit,k);const w=new World(data,false),a=w.add('p');w.equip(a,{unit:'RGM_79',kit:k});assert.equal(a.kit,k);
 const m=unitData(data,a);assert.ok(mainSlots(m,k).some(s=>m.weapons[s].id===data.loadoutLibrary[key].weapon.id));
});

test('each available main replacement has a valid animation, slot and cost',()=>{for(const base of [data,...Object.values(data.roster)]){const token=base.unit.weaponKits[0].id,spec=loadoutSpec(base,token);for(let i=0;i<spec.keys.length;i++)for(const key of replacementKeys(base,spec.defaults.main[i],i)){if(spec.keys.includes(key)&&spec.keys[i]!==key)continue;const next=replaceMainWeapon(base,token,i,key),model=unitData(data,{unitId:base.unit.id,kit:next});assert.ok(mainSlots(model,next).every(slot=>model.weapons[slot]),base.unit.id+'/'+key);assert.ok(Number.isFinite(loadoutCost(data,base.unit.id,next)));const entry=base.loadoutLibrary[key];if(entry.portable&&entry.layers.length){const actor={unitId:base.unit.id,kit:next,slot:mainSlots(model,next)[i],hp:1,shield:1,lastShot:[],angle:0};assert.ok(model.unit.layers.some(l=>entry.layers.includes(l.name)&&visible(l,actor,model,0)),base.unit.id+'/'+key+' has no visible weapon');}}}});
