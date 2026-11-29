import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory} from '../tools/build-armaments.mjs';import {equipmentFor} from '../public/editor-model.js';
import {loadoutSpec} from '../public/weapon-loadout.js';import {unitData} from '../public/catalog.js';import {muzzlePosition} from '../public/skeleton.js';
const armory=readArmory(),data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('shared armory contains no machine-specific weapon entries or unresolved aliases',()=>{
 assert.equal(Object.keys(armory.weapons).filter(k=>k.includes('@')).length,0);assert.equal(Object.keys(armory.aliases).length,294);
 for(const key of Object.values(armory.aliases))assert.ok(armory.weapons[key],key);
 for(const[id,c]of Object.entries(armory.units))for(const kit of c.kits)for(const row of equipmentFor(armory,id,kit.id))assert.ok(armory.weapons[row.key],id+'/'+row.key);
});
test('legacy player slot tokens resolve to shared weapons',()=>{
 let checked=0;for(const model of [data,...Object.values(data.roster)])for(const [kit,defaults]of Object.entries(model.weaponLoadouts)){
 const keys=defaults.main.map(k=>Object.entries(model.weaponAliases).find(([,v])=>v===k)?.[0]||k);
 const spec=loadoutSpec(model,'slots:'+JSON.stringify([kit,keys]));assert.ok(spec,model.unit.id+'/'+kit);assert.deepEqual(spec.keys,defaults.main);checked++;
 }assert.ok(checked>100);
});
test('handheld attachments do not override weapon muzzle or balance',()=>{
 for(const p of Object.values(armory.profiles))for(const[key,a]of Object.entries(p.weaponAdapters||{}))if(armory.weapons[key].mountType==='handheld')assert.equal(a.weapon,undefined,key);
 for(const model of [data,...Object.values(data.roster)])for(const [key,e]of Object.entries(model.loadoutLibrary)){
 if(!e.portable||e.weapon.type==='melee')continue;const m=e.weapon.muzzle;if(!m)continue;
 for(const port of m.mounts||[m])if(port.layer)assert.ok(model.unit.layers.some(l=>l.name===port.layer),model.unit.id+'/'+key+'/'+port.layer);
 }
});
test('moving a held weapon moves its muzzle without editing gun coordinates',()=>{
 const root=structuredClone(data),actor={unitId:'RGM_79_G',kit:'machine_gun',x:500,y:500,angle:0,slot:1,primarySlot:1,clip:'Common_Idle',clipStart:0,comboIndex:0,lastShot:[],elevation:1};
 const model=unitData(root,actor),slot=model.weapons.findIndex(w=>w.id==='EF_100mmMG'),w=model.weapons[slot];assert.ok(slot>=0);actor.slot=slot;actor.primarySlot=slot;
 const before=muzzlePosition(root,actor,slot,0),point=structuredClone(w.muzzle),layer=model.unit.layers.find(l=>l.name===w.muzzle.layer);
 layer.offset={...layer.offset,x:layer.offset.x+6};const after=muzzlePosition(root,actor,slot,0);
 assert.ok(Math.hypot(after.x-before.x,after.y-before.y)>10);assert.deepEqual(w.muzzle,point);
});
