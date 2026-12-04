import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {SpatialGrid,MinHeap,mapCandidates,invalidateMapIndex} from '../public/spatial-grid.js';
import {circleHitsMap,mapRayContact} from '../public/battle-map.js';
import {interestSnapshot,validView} from '../public/interest.js';
import {flightDelta,restoreFlightState} from '../public/state-stream.js';
import {World} from '../public/simulation.js';
test('spatial buckets deduplicate overlaps and reuse emptied buckets',()=>{
 const grid=new SpatialGrid(10),a={id:1};grid.insert(a,-12,-12,12,12);
 assert.deepEqual(grid.query(-20,-20,20,20),[a]);const buckets=[...grid.cells.values()];grid.clear();grid.insert(a,0,0,0,0);
 assert.ok(buckets.includes([...grid.cells.values()][0]));assert.deepEqual(grid.query(-20,-20,-11,-11),[]);
 const heap=new MinHeap();for(const n of [7,2,9,0,1,2])heap.push(n,n);assert.deepEqual(Array.from({length:6},()=>heap.pop()),[0,1,2,2,7,9]);
});
test('rotated obstacle broad phase preserves brute-force circle and ray results',()=>{
 let seed=42;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const obstacles=Array.from({length:150},(_,id)=>({id,x:random()*9000,y:random()*9000,width:50+random()*500,height:50+random()*500,angle:random()*Math.PI,hp:1})),map={obstacles};
 for(let i=0;i<250;i++){
  const x=random()*9000,y=random()*9000,r=10+random()*100,ex=x+random()*1800-900,ey=y+random()*1800-900;
  assert.equal(circleHitsMap(map,x,y,r),obstacles.some(o=>circleHitsMap({obstacles:[o]},x,y,r)));
  const brute=obstacles.map(o=>mapRayContact({obstacles:[o]},x,y,ex,ey)).sort((a,b)=>a.t-b.t)[0];assert.equal(mapRayContact(map,x,y,ex,ey).t,brute.t);
 }
 obstacles[0].hp=0;assert.ok(!circleHitsMap({obstacles:[obstacles[0]]},obstacles[0].x,obstacles[0].y,1));
 obstacles[0].x=-100;invalidateMapIndex(map);assert.ok(mapCandidates(map,-101,obstacles[0].y-1,-99,obstacles[0].y+1).includes(obstacles[0]));
});
test('interest views preserve global units, own shots and ground attacks across view changes',()=>{
 const p={id:1,x:20000,y:20000,speed:100,angle:0,life:3},s={time:1,actors:[{id:'a',aimX:12}],events:[],projectiles:[p,{...p,id:2,owner:'self'},{...p,id:3,groundTarget:{x:0,y:0}},{...p,id:4,x:0,y:0}]};
 const view={x:0,y:0,width:2000,height:1000};assert.equal(interestSnapshot(s,null,'self'),s);assert.ok(!validView({...view,width:Infinity}));
 const old=interestSnapshot(s,view,'self');assert.equal(old.actors,s.actors);assert.deepEqual(old.projectiles.map(p=>p.id),[2,3,4]);
 const next=interestSnapshot({...s,time:1.1},{...view,x:20000,y:20000},'self');assert.deepEqual(restoreFlightState(old,flightDelta(old,next)),next);
 const back=interestSnapshot({...s,time:1.2},view,'self');assert.deepEqual(restoreFlightState(next,flightDelta(next,back)),back);
});
test('wire snapshots remove AI planning fields but preserve aim coordinates',()=>{
 const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url),'utf8'));
 const world=new World(data,false),a=world.add('a',false);a.aimX=123;a.aimY=456;a.aiPath=[{x:1,y:2}];a.aiStyle={};
 const wire=world.snapshot().actors[0];assert.equal(wire.aimX,123);assert.equal(wire.aimY,456);assert.ok(!('aiPath' in wire));assert.ok(!('aiStyle' in wire));
});

test('pooled visual particles expire in place and reuse objects without moving active particles',async()=>{
 const {GroundParticles}=await import('../public/ground-particles.js'),fx=new GroundParticles(),actor={id:'a',x:1,y:2,angle:0,hp:1};fx.emit(actor,0,true);
 const items=new Set(fx.particles),array=fx.particles;fx.update([],2);assert.equal(fx.particles,array);assert.equal(fx.particles.length,0);
 fx.emit(actor,3,false);assert.ok(fx.particles.every(p=>items.has(p)));assert.equal(new Set(fx.particles).size,fx.particles.length);
 fx.clear();assert.ok(fx.pool.free.length<=1400);
});

test('cached map buckets preserve order and isolate returned arrays',()=>{
 const right={x:520,y:100,width:6,height:6,angle:0};
 const left={...right,x:500};
 const map={obstacles:[right,left]};
 const lookup=ordered=>mapCandidates(map,495,95,525,105,ordered);
 assert.deepEqual(lookup(false),[left,right]);
 assert.deepEqual(lookup(true),[right,left]);
 lookup(true).pop();
 right.hp=0;
 assert.deepEqual(lookup(true),[right,left]);
 assert.equal(lookup(true)[0].hp,0);
 map.obstacles=[left];
 assert.deepEqual(lookup(true),[left]);
});
