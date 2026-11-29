import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {eventEffects} from '../public/effects.js';import {ORBITAL_PVP_MAP} from '../public/pvp-maps.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('HQ melee and ranged damage emit playable impact effects without destroying HQ',()=>{
 for(const type of ['melee','ranged']){
 const w=new World(data,false,ORBITAL_PVP_MAP),a=w.add('shooter'),hq=w.map.obstacles.find(b=>b.headquarters&&b.owner!==a.team),before=w.match.gauge[hq.owner],hp=hq.hp;
 const point={x:hq.x-hq.width/2,y:hq.y,angle:.7};w.damageBuilding(hq,a,{type,damageComponents:{bullet:1000}},1,point);
 const hits=w.events.filter(e=>e.type==='hit');assert.equal(hits.length,1);assert.equal(hits[0].x,point.x);assert.equal(hits[0].angle,.7);
 assert.ok(eventEffects(data,hits[0]).every(id=>data.effects[id]));assert.ok(eventEffects(data,hits[0]).length);
 assert.equal(hq.hp,hp);assert.ok(w.match.gauge[hq.owner]<before);assert.ok(!w.events.some(e=>e.type==='buildingDestroyed'));
 }
});
test('HQ projectile contact emits one effect at surface, not its centre',()=>{
 const w=new World(data,false,ORBITAL_PVP_MAP),a=w.add('shooter'),hq=w.map.obstacles.find(b=>b.headquarters&&b.owner!==a.team);
 a.x=hq.x-600;a.y=hq.y;a.angle=0;const x=hq.x-260;
 w.projectiles.push({id:999,owner:a.id,unitId:a.unitId,slot:2,x,y:hq.y,angle:0,speed:12000,life:1,t:0});
 const before=w.match.gauge[hq.owner];w.step(1/60);
 const hits=w.events.filter(e=>e.type==='hit');assert.equal(hits.length,1);assert.ok(Math.abs(hits[0].x-(hq.x-hq.width/2))<1);assert.equal(hits[0].y,hq.y);assert.ok(eventEffects(data,hits[0]).length);assert.ok(w.match.gauge[hq.owner]<before);
});
