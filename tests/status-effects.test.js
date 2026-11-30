import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {muzzlePosition} from '../public/skeleton.js';import {updateAbilities} from '../public/unit-abilities.js';import {BoostTrails} from '../public/boost-trails.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
const advance=(w,s)=>{for(let t=0;t<s-1e-8;t+=1/60)w.step(1/60);};
test('heat rod applies independent two-second STUN and preserves inertia while cancelling controlled movement and attacks',()=>{
 const world=new World(data,false),a=world.add('a'),b=world.add('b',false,2000,2000);b.team=1;b.shield=0;b.spawnProtectedUntil=0;b.attack={slot:1};b.vx=100;
 const rod=Object.values(data.roster).flatMap(m=>m.weapons).find(w=>w.statusStun===2);assert.ok(rod);world.damage(b,a,rod,0);assert.equal(b.stun,'stun');assert.equal(b.stunUntil,2);assert.equal(b.vx,100);assert.equal(b.attack,null);advance(world,2.1);assert.equal(b.stun,null);
});
test('EXAM and HADES stop at ten percent and apply exactly one second of STUN',()=>{
 for(const id of ['RX_79_BD_1','RX_80PR']){const w=new World(data,false),a=w.add('a');w.equip(a,{unit:id});const m=unitData(data,a),spec=m.unit.abilities.find(s=>s.type==='overdrive');a.systemId=spec.id;a.systemUntil=60;a.hp=m.unit.stats.hp*.1;updateAbilities(w,a,m,.01);assert.equal(a.systemId,null);assert.equal(a.stun,'stun');assert.equal(a.stunUntil,1);updateAbilities(w,a,m,.01);assert.equal(a.stunUntil,1);}
});
test('overboost burns HP without a ten-percent floor and reaches normal death handling',()=>{
 const w=new World(data,false),a=w.add('a');w.equip(a,{unit:'EMS_10_1'});const m=unitData(data,a);a.systemId=m.unit.abilities.find(s=>s.type==='overboost').id;a.systemUntil=60;a.hp=1;a.spawnProtectedUntil=0;updateAbilities(w,a,m,.1);assert.ok(a.hp<=0);assert.ok(a.deathPending);
});
test('flame jet hits repeatedly in its cone, applies burning and is blocked by walls',()=>{
 const w=new World(data,false),a=w.add('a');w.equip(a,{unit:'RTX_440'});a.angle=0;const m=unitData(data,a),slot=m.weapons.findIndex(w=>w.flame);a.ammo[slot]=5;a.en=10000;a.secondaryRemaining=1;w.muzzle=(a,s)=>muzzlePosition(data,a,s,w.time);const origin=w.muzzle(a,slot),b=w.add('b',false,origin.x+130,origin.y);b.team=1;b.spawnProtectedUntil=0;b.hp=100000;const hp=b.hp;w.emit(a,slot,true);assert.equal(w.projectiles.length,1);assert.ok(w.projectiles[0].flame);advance(w,.5);assert.ok(b.hp<hp);assert.ok(b.burnUntil>w.time);const after=b.hp;advance(w,1.5);assert.ok(b.hp<after);
 const c=w.add('c',false,origin.x+190,origin.y);c.team=1;c.spawnProtectedUntil=0;const chp=c.hp;w.map={obstacles:[{id:'wall',x:origin.x+80,y:origin.y,width:20,height:300,angle:0,hp:1e8}],points:[],spawns:[{x:0,y:0},{x:2000,y:2000}],width:5000,height:5000};w.emit(a,slot,true);advance(w,.2);assert.equal(c.hp,chp);
});
test('boost trails are bounded, world-space and respect the particle switch',()=>{
 const w=new World(data,false),a=w.add('a');a.boosting=true;a.hp=100;const trails=new BoostTrails();trails.update(data,[a],1,true,()=>true);assert.equal(trails.points.length,2);const x=trails.points[0].x;a.x+=100;trails.update(data,[a],1.1,true,()=>true);assert.equal(trails.points[0].x,x);trails.update(data,[a],1.2,false,()=>true);assert.equal(trails.points.length,0);
});

test('normal EXAM and HADES expiry also applies one second STUN exactly once',()=>{
 for(const id of ['RX_79_BD_1','RX_80PR']){const w=new World(data,false),a=w.add('a');w.equip(a,{unit:id});const m=unitData(data,a);a.systemId=m.unit.abilities.find(s=>s.type==='overdrive').id;a.systemUntil=5;w.time=5;updateAbilities(w,a,m,0);assert.equal(a.systemId,null);assert.equal(a.stun,'stun');assert.equal(a.stunUntil,6);w.time=5.5;updateAbilities(w,a,m,0);assert.equal(a.stunUntil,6);}
});
