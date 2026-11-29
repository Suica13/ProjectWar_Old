import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {replaceMainWeapon,replacementKeys} from '../public/weapon-loadout.js';
import {World} from '../public/simulation.js';import {unitData,normalizeLoadout,secondarySlots} from '../public/catalog.js';import {visible,muzzlePosition} from '../public/skeleton.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('Efreet custom loadout keeps vulcan enabled and fires a complete burst',()=>{
 const base=unitData(data,'MS_08TX'),legacy=base.unit.defaultWeaponKit||base.unit.weaponKits[0].id,defaults=base.weaponLoadouts[legacy],kit='slots:'+JSON.stringify([legacy,defaults.main]);
 assert.equal(normalizeLoadout(data,{unit:'MS_08TX',kit}).secondary,true);
 const world=new World(data,false),a=world.add('a',false,1000,1000,'MS_08TX');world.equip(a,{unit:'MS_08TX',kit});const m=unitData(data,a),slot=secondarySlots(m,kit).find(s=>m.weapons[s].id==='Common_DoubleVulcan_MS');assert.ok(slot!=null);a.secondarySlot=slot;let shots=0;const emit=world.emit.bind(world);world.emit=(...args)=>{const before=world.projectiles.length;emit(...args);shots+=world.projectiles.length-before;};world.muzzle=(actor,s)=>muzzlePosition(data,actor,s,world.time,2.6);
 world.input('a',{slot:a.slot,secondary:true});for(let n=0;n<110;n++)world.step(1/60);assert.equal(shots,m.weapons[slot].burst.count);assert.equal(shots,16);
});
test('GM sniper 100mm and burst variant have visible held sprites',()=>{
 const fixture=structuredClone(data),base=unitData(fixture,'RGM_79_G_SP');base.weaponReplacements[2]=[...base.weaponReplacements[2],'EF_100mmMG'];
 for(const key of ['EF_100mmMG','EF_100mmMG_Burst3']){
 const entry=base.loadoutLibrary[key];assert.ok(entry);const defaults=base.weaponLoadouts.kit_2;const index=defaults.main.findIndex((k,i)=>replacementKeys(base,k,i,defaults.mainOrders[i]).includes(key));assert.ok(index>=0,key);const kit=replaceMainWeapon(base,'kit_2',index,key);const a={unitId:'RGM_79_G_SP',kit,slot:entry.slot,hp:100,parts:{},lastShot:[]};
 const m=unitData(fixture,a);a.slot=m.weapons.findIndex(w=>w.id===entry.weapon.id);assert.ok(a.slot>=0);
 const layers=m.unit.layers.filter(l=>l.texture.includes('100mm')&&l.bone==='RightArm');assert.ok(layers.some(l=>visible(l,a,m,10)),key);
 }
});
