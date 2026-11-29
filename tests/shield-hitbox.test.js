import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {shieldBoxes,shieldRay,bodyRay} from '../public/shield-hitbox.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
function setup(){const w=new World(data,false,{width:3000,height:3000,obstacles:[],points:[],spawns:[{x:200,y:200},{x:2000,y:2000}]}),a=w.add('a',false,300,300),b=w.add('b',false,1500,1500);a.team=0;b.team=1;b.angle=0;b.input.angle=0;return {w,a,b};}
test('shield plate follows arm rotation and disappears on destruction',()=>{const {w,b}=setup(),m=unitData(data,b),box=shieldBoxes(m,b,w.time)[0];assert.ok(box);assert.ok(box.halfHeight>box.halfWidth*3);const dx=box.x-b.x,dy=box.y-b.y;b.angle=Math.PI;const turned=shieldBoxes(m,b,w.time)[0];assert.ok(Math.abs(turned.x-b.x+dx)<.01);assert.ok(Math.abs(turned.y-b.y+dy)<.01);b.shield=0;assert.deepEqual(shieldBoxes(m,b,w.time),[]);});
test('unguarded projectile hits physical shield, opposite side hits body',()=>{for(const side of [1,-1]){const {w,a,b}=setup(),box=shieldBoxes(unitData(data,b),b,w.time)[0],dx=box.x-b.x,dy=box.y-b.y,n=Math.hypot(dx,dy),x=b.x+dx/n*180*side,y=b.y+dy/n*180*side;
 const plate=shieldRay([box],x,y,b.x,b.y),body=bodyRay(x,y,b.x,b.y,b,40);if(side===1)assert.ok(plate<body,JSON.stringify({plate,body,box}));else assert.ok(body<plate);
 b.shield=100000;const hp=b.hp,shield=b.shield;w.projectiles.push({id:999,owner:a.id,unitId:a.unitId,kit:a.kit,slot:1,x,y,angle:Math.atan2(b.y-y,b.x-x),speed:12000,life:1,t:0});w.step(1/60);
 assert.equal(b.guarding,false);if(side===1){assert.ok(b.shield<shield);assert.equal(b.hp,hp);}else{assert.equal(b.shield,shield);assert.ok(b.hp<hp);}
 }});
