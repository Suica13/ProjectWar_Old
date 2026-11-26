import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {SnapshotTimeline,LocalMotion} from '../public/network-motion.js';
import {World} from '../public/simulation.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('jittered 30 Hz snapshots produce monotonic continuous 120 Hz boosted motion',()=>{
 const timeline=new SnapshotTimeline();let seq=0,last=-Infinity,lastTime=-Infinity,maxStep=0;
 for(let now=0;now<2000;now+=1000/120){
  while(seq*1000/30+[0,12,3,20,8][seq%5]<=now){
   const time=seq/30;timeline.push({time,actors:[{id:'b',hp:100,unitId:'MS_09',x:time*520,y:0,angle:0,vx:520,vy:0}]},now);seq++;
  }
  const frame=timeline.sample(now);if(!frame)continue;
  const x=frame.actors[0].x;assert.ok(x>=last-1e-7,`${x} < ${last}`);assert.ok(frame.time>=lastTime);
  if(Number.isFinite(last))maxStep=Math.max(maxStep,x-last);
  last=x;lastTime=frame.time;
 }
 assert.ok(maxStep<8,`largest 120 Hz movement: ${maxStep}`);
 const held=timeline.sample(5000);const stopped=timeline.sample(6000);assert.equal(stopped.actors[0].x,held.actors[0].x);
});
test('local movement responds before acknowledgement, reconciles and respects stun and teleport',()=>{
 const w=new World(data,false),a=w.add('a',false,1600,1600);a.elevation=0;
 const prediction=new LocalMotion({...data,battleMap:null});prediction.accept(w.snapshot(),'a',0);
 const seq=prediction.input('a',{x:1,y:0,aim:0,slot:1,boost:true},16);
 const shown=prediction.render(a,20);assert.ok(shown.x>a.x);assert.equal(a.x,1600);assert.equal(shown.hp,a.hp);
 w.input('a',{x:1,y:0,aim:0,slot:1,boost:true});w.step(1/60);a.inputSeq=seq;
 prediction.accept(w.snapshot(),'a',50);assert.equal(prediction.pending.length,0);
 assert.ok(Math.abs(prediction.render(a,51).x-shown.x)<10);
 a.stun='daze';a.vx=a.vy=0;prediction.accept(w.snapshot(),'a',70);assert.equal(prediction.render(a,80).x,a.x);
 a.stun=null;a.x=3000;prediction.accept(w.snapshot(),'a',90);assert.ok(Math.abs(prediction.render(a,90).x-3000)<10);
 prediction.input('a',{x:0,y:0,aim:0,slot:1},90);prediction.input('a',{x:0,y:0,aim:0,slot:1},90);
 assert.ok(Number.isFinite(prediction.render(a,90).x));
});
