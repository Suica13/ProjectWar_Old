import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {World} from '../public/simulation.js';
import {SnapshotTimeline} from '../public/network-motion.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('crowd decisions run at 20 Hz while movement continues on every physics step',()=>{
 const w=new World(data,false);w.finishMatch=()=>{};w.profileAI={};
 const a=w.add('thinker',true,1000,1000);a.team=0;
 w.points=[{id:'goal',x:3000,y:1000,radius:100,owner:null}];
 for(let i=0;i<23;i++){const b=w.add('idle'+i,false,5000+i*100,5000);b.team=0;}
 let moving=0;for(let i=0;i<60;i++){const x=a.x,y=a.y;w.step(1/60);if(Math.hypot(a.x-x,a.y-y)>.001)moving++;}
 assert.ok(w.profileAI.decisions>=19&&w.profileAI.decisions<=23,String(w.profileAI.decisions));
 assert.ok(moving>=55,String(moving));assert.ok(Math.abs(w.time-1)<1e-8);
});
test('reused presentation objects never mutate source snapshots and refresh changed equipment',()=>{
 const t=new SnapshotTimeline(),a={id:'a',hp:100,unitId:'RGM_79',x:0,y:0,vx:100,angle:0,slot:1,ammo:[3]};
 t.push({time:0,actors:[a]},0);const first=t.sample(0,true).actors[0];
 first.renderTime=42;first.inSpace=true;const next=t.sample(16,true).actors[0];
 assert.equal(first,next);assert.equal(a.renderTime,undefined);assert.equal(a.inSpace,undefined);assert.equal(a.x,0);
 const b={...a,x:50,slot:2};t.push({time:.5,actors:[b]},500);
 const current=t.sample(1000,true).actors[0];assert.equal(current.slot,2);assert.notEqual(current,first);assert.equal(b.renderTime,undefined);
 const plain=t.sample(1010).actors[0];assert.notEqual(plain,current);
});
test('local snapshots retain independent top-level values without changing network filtering',()=>{
 const w=new World(data,false),a=w.add('a',true,100,100);a.aiDecisionTick=12;
 const local=w.snapshot({local:true});a.x=200;assert.equal(local.actors[0].x,100);
 assert.equal(w.snapshot().actors[0].aiDecisionTick,undefined);
});
