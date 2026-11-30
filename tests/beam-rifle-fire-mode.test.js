import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {World} from '../public/simulation.js';
import {unitData} from '../public/catalog.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('ordinary beam rifles fire once per press without retaining native bursts',()=>{
 for(const model of [data,...Object.values(data.roster)])for(const w of model.weapons){
  if(model.unit.vehicleController||w.balanceStatus==='placeholder'||w.category!=='beam_rifle'||w.chargeSeconds)continue;
  if(w.fireMode==='burst'){assert.ok(w.volley?.count>1||w.burst?.count>1);continue;}assert.equal(w.fireMode,'semi',w.id);assert.equal(w.pellets,1);assert.equal(w.volley,undefined);assert.equal(w.burst,undefined);
 }
 const world=new World(data,false),a=world.add('pilot',false,1000,1000,'RX_78_1');
 const model=unitData(data,a),slot=model.weapons.findIndex(w=>w.category==='beam_rifle'&&!w.chargeSeconds);
 assert.ok(slot>0);a.slot=slot;a.primarySlot=slot;a.input.slot=slot;
 const shots=[];const original=world.event.bind(world);world.event=(type,extra)=>{if(type==='fire')shots.push(extra);original(type,extra);};
 const step=(n)=>{for(let i=0;i<n;i++)world.step(1/60);};
 world.input(a.id,{slot,fire:true});step(180);assert.equal(shots.length,1);
 world.input(a.id,{slot,fire:false});world.input(a.id,{slot,fire:true});step(20);assert.equal(shots.length,2);
 // A click during cooldown is discarded, not replayed seconds later.
 world.input(a.id,{slot,fire:false});world.input(a.id,{slot,fire:true});step(180);assert.equal(shots.length,2);
});
