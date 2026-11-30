import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World,TUNING} from '../public/simulation.js';import {drawProjectile} from '../public/effects.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('projectile sweeps hit at 39 units and miss outside the enlarged 40-unit contact radius',()=>{
 for(const offset of [39,41]){
  const w=new World(data,false),a=w.add('a',false,1000,1000),b=w.add('b',false,1100,1000+offset);a.team=0;b.team=1;b.spawnProtectedUntil=0;b.shield=0;
  let hits=0;w.damage=()=>hits++;
  w.projectiles.push({id:999,owner:a.id,unitId:a.unitId,slot:2,x:1000,y:1000,angle:0,speed:12000,life:1,t:0});
  w.step(1/60);assert.equal(hits,offset<40?1:0);
 }
 assert.equal(TUNING.radius,32,'unit movement collider remains unchanged');
});
test('head vulcan sprite length is halved without scaling width or combat data',()=>{
 for(const model of [data,...Object.values(data.roster)])for(const [slot,w] of model.weapons.entries()){
  if(w.id!=='Common_DoubleVulcan_MS')continue;
  const cfg=w.projectile,scales=[];const ctx=new Proxy({globalAlpha:1,scale:(...v)=>scales.push(v)},{get:(o,k)=>k in o?o[k]:()=>{}});
  drawProjectile(ctx,model,{[cfg.texture.replace('../../','')]:{width:8,height:20}},{unitId:model.unit.id,weapon:w.id,slot,x:0,y:0,angle:0,life:1,speed:100},0,true);
  assert.equal(scales[0][1],scales[0][0]*(cfg.lengthScale??1));assert.ok(cfg.trail.lifetime>0);
 }
});
