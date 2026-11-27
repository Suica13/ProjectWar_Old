import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {weaponEnergyBlocked} from '../public/catalog.js';import {drawProjectile} from '../public/effects.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('EN red fill reflects unaffordable shots/reloads without blocking loaded magazines or free weapons',()=>{
 const heat={energyMode:'heat',energyCost:25},mag={energyMode:'magazine',reloadEnergy:60};
 assert.ok(weaponEnergyBlocked({en:24},heat,1));assert.ok(!weaponEnergyBlocked({en:25},heat,1));
 assert.ok(weaponEnergyBlocked({en:59,ammo:[0,0]},mag,1));assert.ok(!weaponEnergyBlocked({en:60,ammo:[0,0]},mag,1));
 assert.ok(!weaponEnergyBlocked({en:0,ammo:[0,3]},mag,1));assert.ok(!weaponEnergyBlocked({en:0,ammo:[0,0],reload:2,reloadSlot:1},mag,1));assert.ok(!weaponEnergyBlocked({en:0},{energyMode:'free',energyCost:0},0));
});
test('heavy projectiles retain original sprites and distinct trails in crowded battles',()=>{
 for(const model of [data,...Object.values(data.roster)])for(const [slot,w] of model.weapons.entries()){
  if(!['cannon','bazooka','missile'].includes(w.category))continue;
  const cfg=w.projectile;assert.ok(fs.existsSync(new URL('../public/assets/'+cfg.texture.replace('../../',''),import.meta.url)));assert.notEqual(cfg.trail.kind,'tracer');
  if(w.category==='bazooka'&&w.type!=='beam'){assert.equal(cfg.scale,1.15);assert.equal(cfg.trail.lifetime,.357);assert.equal(cfg.trail.alpha,.45);}
  const image={width:12,height:24},drawn=[];const ctx=new Proxy({globalAlpha:1,drawImage:(...v)=>drawn.push(v)},{get:(o,k)=>k in o?o[k]:()=>{}});
  drawProjectile(ctx,data,{[cfg.texture.replace('../../','')]:image},{unitId:model.unit.id,slot,x:0,y:0,angle:0,life:1,speed:100},0,true);assert.equal(drawn[0][0],image);
 }
});

test('machine gun sprites and traces use original colors at full opacity, including aged trails',async()=>{
 const {ProjectileTrails}=await import('../public/projectile-trails.js');
 for(const model of [data,...Object.values(data.roster)])for(const w of model.weapons.filter(w=>w.category==='machine_gun'&&w.projectile)){
  assert.equal(w.projectile.alpha,1);assert.equal(w.projectile.tintBrightness,undefined);assert.equal(w.projectile.trail.color,'#ffe4a0');assert.equal(w.projectile.trail.alpha,1);assert.equal(w.projectile.trail.opaque,true);
 }
 const slot=data.weapons.findIndex(w=>w.category==='machine_gun'),trail=data.weapons[slot].projectile.trail,renderer=new ProjectileTrails(data,{[trail.texture]:{}}),p={id:1,unitId:data.unit.id,slot,x:0,y:0,angle:0,speed:1000,life:1,t:0};
 renderer.update([p],0);p.x=20;renderer.update([p],.02);const alphas=[],ctx=new Proxy({globalAlpha:1,drawImage(){alphas.push(this.globalAlpha)}},{get:(o,k)=>k in o?o[k]:()=>{}});renderer.draw(ctx,[],.04);assert.ok(alphas.length);assert.ok(alphas.every(v=>v===1));
});
