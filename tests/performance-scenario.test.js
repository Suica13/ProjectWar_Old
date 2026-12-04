import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {World} from '../public/simulation.js';
import {createPerformanceWorld} from '../public/performance-scenario.js';
import {NEWCITY_MAP} from '../public/newcity-map.js';

const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('device benchmark uses real training targets and equal combat teams',()=>{
 const training=createPerformanceWorld(data,NEWCITY_MAP,'idle20','pilot');
 assert.equal(training.training,true);assert.equal(training.actors.size,20);
 assert.equal(training.actors.get('pilot').awaitingSortie,false);
 assert.ok([...training.actors.values()].every(a=>!a.bot));
 for(const n of [50,100]){
  const world=createPerformanceWorld(data,NEWCITY_MAP,'battle'+n,'pilot');
  assert.equal(world.actors.size,n);
  assert.equal([...world.actors.values()].filter(a=>a.team===1).length,n/2);
  assert.equal([...world.actors.values()].filter(a=>a.bot).length,n-1);
  world.step(1/60);assert.ok(!world.match.ended);
 }
});
test('explicit spawn coordinates work even if the team base has no free spawn',()=>{
 const world=new World(data,false,{...NEWCITY_MAP,spawns:NEWCITY_MAP.spawns.map(p=>({...p,x:-10000,y:-10000}))});
 const actor=world.add('training-target',true,300,400);
 assert.deepEqual([actor.x,actor.y,actor.angle],[300,400,world.map.spawns[1].angle??-Math.PI/2]);
 assert.throws(()=>world.add('normal-pilot'),/No clear team spawn/);
});

