import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {actorLocalPose} from '../public/skeleton.js';import {mainSlots,unitData} from '../public/catalog.js';import {pilotState} from '../public/pilot-sync.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('switch holds standing idle for one second, then resumes; timestamp synchronizes',()=>{
 const world=new World(data,false),a=world.add('p',false,1500,1500),model=unitData(data,a),slot=mainSlots(model,a.kit).find(s=>s!==a.slot);
 world.input(a.id,{slot});world.step(.02);assert.equal(a.idleSuppressedUntil,world.time+1);
 for(let i=0;i<30;i++)world.step(1/60);
 const first=actorLocalPose(data,a,.7),second=actorLocalPose(data,a,.9);assert.deepEqual(first,second);
 assert.notDeepEqual(second,actorLocalPose(data,a,1.4));assert.equal(pilotState(a,5).idleSuppressedUntil,a.idleSuppressedUntil+5);
 a.moving=true;a.walkStart=.5;assert.notDeepEqual(actorLocalPose(data,a,.7),actorLocalPose(data,a,.9));
});
