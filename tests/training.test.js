import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {TrainingWorld} from '../public/training.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('training starts active with three stationary GM targets and no introduction',()=>{
 const w=new TrainingWorld(data,'pilot',{unit:'RGM_79_G'},'Pilot');assert.equal(w.match.phase,'active');assert.equal(w.match.introElapsed,undefined);
 const targets=[...w.actors.values()].filter(a=>a.team===1);assert.equal(targets.length,3);assert.ok(targets.every(a=>a.unitId==='RGM_79'&&!a.bot&&!a.trainingActive));
 const start=targets.map(a=>[a.x,a.y]);for(let i=0;i<120;i++)w.step(1/60);
 targets.forEach((a,i)=>{assert.deepEqual([a.x,a.y],start[i]);assert.equal(a.attack,null);});
 w.match.remaining=0;w.match.gauge=[0,0];w.step(1/60);assert.equal(w.match.ended,false);
});
test('switching replaces state in place without deployment and AI can be toggled',()=>{
 const w=new TrainingWorld(data,'pilot',{unit:'RGM_79_G'},'Pilot'),old=w.actors.get('pilot'),pos=[old.x,old.y];old.hp=0;old.en=0;old.stun='stagger';old.reload=3;
 const a=w.switchPlayer('RX_78_2');assert.equal(a.unitId,'RX_78_2');assert.deepEqual([a.x,a.y],pos);assert.ok(a.hp>0&&a.en>0);assert.equal(a.stun,null);assert.equal(a.reload,0);assert.equal(a.entryActive,false);assert.equal(a.elevation,0);
 const enemy=w.spawnEnemy('MS_09',true);assert.equal(enemy.bot,true);w.setActive(enemy.id,false);assert.equal(enemy.bot,false);assert.equal(enemy.input.fire,false);w.setActive(enemy.id,true);assert.equal(enemy.bot,true);
});
