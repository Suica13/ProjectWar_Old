import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {World} from '../public/simulation.js';import {unitData,secondarySlots} from '../public/catalog.js';import {muzzlePosition,visible} from '../public/skeleton.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('head vulcans alternate actual muzzle positions in every equipped secondary slot',()=>{
 let checked=0;
 for(const id of [data.unit.id,...Object.keys(data.roster)]){const world=new World(data,false),a=world.add('a');world.equip(a,{unit:id});const m=unitData(data,a);for(const slot of secondarySlots(m,a.kit)){const w=m.weapons[slot];if(!/Vulcan/.test(w.id))continue;const muzzle=w.muzzle.mounts?.[0]||w.muzzle;if(!muzzle.alternatingOffsetX)continue;a.angle=0;a.secondarySlot=slot;world.muzzle=(actor,s)=>muzzlePosition(data,actor,s,world.time);const points=[];for(let i=0;i<3;i++){world.emit(a,slot,true);const p=world.projectiles.at(-1),e=world.events.filter(e=>e.type==='fire').at(-1);assert.ok(p);points.push({x:p.x,y:p.y});const origin=muzzlePosition(data,{...a,secondaryBarrel:e.barrel,primaryBarrel:e.primaryBarrel},slot,world.time);assert.equal(p.x,origin.x);assert.equal(p.y,origin.y);}assert.ok(Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y)>10,id);assert.deepEqual(points[0],points[2]);checked++;}}
 assert.ok(checked>=10);
});
test('RX-78-2 AF saber never exposes its hidden javelin in idle or either swing',()=>{
 const world=new World(data,false),a=world.add('a');world.equip(a,{unit:'RX_78_2'});a.slot=0;const m=unitData(data,a);assert.equal(m.weapons[0].template,'melee_A_F');
 for(const comboIndex of [null,0,1]){a.attack=comboIndex==null?null:{slot:0,comboIndex};for(const time of [0,.15,.4,.7]){const layers=m.unit.layers.filter(l=>visible(l,a,m,time));assert.ok(!layers.some(l=>/Javelin/.test(l.name)));assert.ok(layers.some(l=>l.name.startsWith('Armory_')&&/Saber/.test(l.name)));}}
});
