
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {World} from '../public/simulation.js';
import {actorLocalPose} from '../public/skeleton.js';
import {pilotState} from '../public/pilot-sync.js';
import {LANDING_SETTLE} from '../public/entry-animation.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('boost release coasts without walk and holds standing for one second',()=>{
 const w=new World(data,false),a=w.add('p');w.input('p',{x:1,boost:true});
 for(let n=0;n<20;n++)w.step(1/60);
 assert.ok(a.boosting);w.input('p',{x:0,y:0,boost:false});w.step(1/60);
 assert.equal(a.boosting,false);assert.equal(a.moving,false);assert.notEqual(a.clip,'OnMovingWalk');assert.ok(a.restPoseUntil>=w.time+.99);
 assert.equal(pilotState(a,5).restPoseUntil,a.restPoseUntil+5);
 w.input('p',{x:1});w.step(1/60);assert.ok(a.moving);
});
test('ordinary landing starts a one-second hold and idle is sampled as standing',()=>{
 const w=new World(data,false),a=w.add('p');a.elevation=1.1;w.step(1/60);
 assert.ok(a.restPoseUntil>=w.time+.99);
 const p=actorLocalPose(data,a,w.time+.1),q=actorLocalPose(data,a,w.time+.8);
 assert.deepEqual(p,q);assert.ok(LANDING_SETTLE>1);
});
