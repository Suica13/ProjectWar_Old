
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {WATER_TEST_MAP,isSubmerged,advanceHeight} from '../public/water-map.js';import {WaterEnvironment} from '../public/water-environment.js';import {BoostTrails} from '../public/boost-trails.js';import {GroundParticles} from '../public/ground-particles.js';import {World} from '../public/simulation.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('water bounds exclude banks, bridge and flight; boost hover stays underwater',()=>{
 const a={x:1200,y:600,elevation:-15};assert.ok(isSubmerged(WATER_TEST_MAP,a));
 for(const patch of [{x:500},{y:1100},{elevation:30},{elevation:-14.99}])assert.equal(isSubmerged(WATER_TEST_MAP,{...a,...patch}),false);
 const w=new World(data,false,WATER_TEST_MAP),p=w.add('p');assert.equal(isSubmerged(WATER_TEST_MAP,p),false);
});
test('splash transitions persist at world positions and expire without repeated triggers',()=>{
 const env=new WaterEnvironment(),a={id:'a',x:500,y:500,hp:100},sounds=[];const audio={play:(...args)=>sounds.push(args)};
 env.update(WATER_TEST_MAP,[a],0,audio,a);a.x=1200;a.elevation=-15;env.update(WATER_TEST_MAP,[a],.1,audio,a);assert.equal(sounds.length,1);assert.equal(env.splashes[0].x,1200);
 a.x=1300;env.update(WATER_TEST_MAP,[a],.2,audio,a);assert.equal(env.splashes[0].x,1200);assert.equal(sounds.length,1);
 a.x=400;env.update(WATER_TEST_MAP,[a],.3,audio,a);assert.equal(sounds.length,2);env.update(WATER_TEST_MAP,[a],2,audio,a);assert.equal(env.splashes.length,0);
});
test('boost trail lingers after release without following actor; underwater generates no dust',()=>{
 const w=new World(data,false),a=w.add('p');a.boosting=true;const trails=new BoostTrails();trails.update(data,[a],1,true,()=>true);assert.ok(trails.points.length);const origin=trails.points[0].x;a.boosting=false;a.x+=500;trails.update(data,[a],1.4,true,()=>true);assert.equal(trails.points[0].x,origin);trails.update(data,[a],1.8,true,()=>true);assert.ok(trails.points.length>0);assert.equal(trails.points[0].life,1);trails.update(data,[a],2.01,true,()=>true);assert.equal(trails.points.length,0);
 const dust=new GroundParticles();a.boosting=true;a.submerged=true;dust.update([a],1,true);dust.update([a],1.2,true);assert.equal(dust.dust.length,0);
});

test('crossing shore falls gradually and underwater boosting never climbs above the surface',()=>{
 const a={x:790,y:500,elevation:5,boosting:true};a.x=810;advanceHeight(WATER_TEST_MAP,a,1/60);assert.ok(a.elevation<5&&a.elevation>1);assert.equal(isSubmerged(WATER_TEST_MAP,a),false);
 for(let i=0;i<120;i++)advanceHeight(WATER_TEST_MAP,a,1/60);assert.equal(a.elevation,-15);assert.ok(isSubmerged(WATER_TEST_MAP,a));
 for(let i=0;i<60;i++)advanceHeight(WATER_TEST_MAP,a,1/60);assert.equal(a.elevation,-15);
 a.x=500;for(let i=0;i<60;i++)advanceHeight(WATER_TEST_MAP,a,1/60);assert.equal(a.elevation,5);a.boosting=false;advanceHeight(WATER_TEST_MAP,a,1);assert.equal(a.elevation,1);
});

test('surface boost creates persistent water wakes; banks and bridges retain dust',()=>{
 const particles=new GroundParticles(),a={id:'surface',hp:100,x:1200,y:600,elevation:5,boosting:true,overWater:true,submerged:false,vx:200};
 particles.update([a],1,true);assert.ok(particles.dust.length>0);assert.ok(particles.dust.every(p=>p.water));assert.equal(particles.particles.length,0);
 const first=particles.dust[0],x=first.x;a.x+=100;particles.update([a],1.12,true);assert.equal(first.x,x);
 a.submerged=true;a.elevation=-15;particles.update([a],2,true);assert.equal(particles.dust.length,0);
 a.overWater=false;a.submerged=false;a.elevation=5;particles.update([a],3,true);assert.ok(particles.dust.length>0);assert.ok(particles.dust.every(p=>!p.water));
});

test('underwater boost leaves bounded bubble wakes and no dust; disabling particles clears them',()=>{
 const p=new GroundParticles(),a={id:'diver',x:1000,y:600,hp:100,elevation:-15,submerged:true,overWater:true,boosting:true,vx:200};
 p.update([a],1,true);assert.ok(p.bubbles.length);assert.equal(p.dust.length,0);const first=p.bubbles[0],x=first.x;a.x+=60;p.update([a],1.12,true);assert.equal(first.x,x);assert.ok(p.bubbles.every(b=>b.underwater));
 for(let i=0;i<600;i++){a.x+=10;p.update([a],1.13+i/60,true);}assert.ok(p.bubbles.length<=240);p.update([a],12,false);assert.equal(p.bubbles.length,0);
});
