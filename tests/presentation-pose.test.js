import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {World} from '../public/simulation.js';
import {actorLocalPose} from '../public/skeleton.js';
import {presentationPose} from '../public/presentation-pose.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('visual consumers share a frame pose without mutating actors or physics samples',()=>{
 const world=new World(data,false),a=world.add('pose',false,500,500,'RGM_79_G');
 const before=JSON.stringify(a),pose=presentationPose(data,a,.1);
 assert.equal(presentationPose(data,a,.1),pose);
 assert.deepEqual(pose,actorLocalPose(data,a,.1));
 assert.notEqual(actorLocalPose(data,a,.1),pose);
 assert.notEqual(presentationPose(data,a,.2),pose);
 assert.equal(JSON.stringify(a),before);
 const other={...a};assert.notEqual(presentationPose(data,other,.1),pose);
});
