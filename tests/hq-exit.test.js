import test from 'node:test';import assert from 'node:assert/strict';
import {NEWCITY_MAP} from '../public/newcity-map.js';import {prepareHeadquarters} from '../public/headquarters.js';import {resolveMapCollision,mapMovementRayHit,mapRayHit} from '../public/battle-map.js';
test('HQ is centred on base and both sprite and collider shrink ten percent',()=>{const map=prepareHeadquarters(structuredClone(NEWCITY_MAP));for(const base of map.bases){const hq=map.obstacles.find(o=>o.id==='hq-'+base.id),sprite=map.sprites.find(s=>s.buildingId===hq.id);assert.equal(hq.x,base.x);assert.equal(hq.y,base.y);assert.equal(sprite.width,540);assert.equal(hq.width,378);}});
test('unit inside HQ can leave smoothly; outside units cannot enter and shots still hit',()=>{
 const hq={id:'hq',headquarters:true,x:500,y:500,width:378,height:378,angle:0,hp:1e12},map={width:2000,height:2000,obstacles:[hq]},a={x:500,y:500};
 resolveMapCollision(map,a);assert.equal(a.x,500);assert.equal(a.y,500);
 assert.equal(mapMovementRayHit(map,500,500,900,500,32),Infinity);assert.ok(Number.isFinite(mapRayHit(map,200,500,900,500)));
 for(let x=505;x<=750;x+=5){a.x=x;resolveMapCollision(map,a);assert.equal(a.x,x);}
 a.x=710;resolveMapCollision(map,a);assert.equal(a.x,721);
 const b={x:750,y:500};resolveMapCollision(map,b);b.x=710;resolveMapCollision(map,b);assert.equal(b.x,721);
 assert.ok(Number.isFinite(mapMovementRayHit(map,900,500,500,500,32)));
 a.deployedAt=1;a.x=500;resolveMapCollision(map,a);assert.equal(a.x,500);
});
test('new city capture points each retain their original two-layer building',()=>{for(const p of NEWCITY_MAP.points){const sprites=NEWCITY_MAP.sprites.filter(s=>s.x===p.x&&s.y===p.y&&s.label==='ControlPoint_A');assert.equal(sprites.length,2);assert.ok(sprites.some(s=>s.file.endsWith('/ControlPoint_A.png')));}});
