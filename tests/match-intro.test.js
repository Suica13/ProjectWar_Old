import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {World} from '../public/simulation.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
const step=(w,s)=>{for(let i=0;i<Math.round(s*60);i++)w.step(1/60)};
test('selection allows changes for ten seconds, synchronizes drop and freezes action and clock until cutin fades',()=>{
 const w=new World(data,false,data.battleMap),a=w.add('a'),b=w.add('b');w.awaitDeployment(a);w.awaitDeployment(b);w.beginIntro();
 assert.ok(w.deploy('a',{unit:'RGM_79',kit:'beam_spray'}));step(w,5);assert.ok(w.deploy('a',{unit:'MS_06F',kit:'machine_gun'}));const x=a.x,y=a.y;
 w.input('a',{x:1,fire:true,boost:true});step(w,5.1);assert.equal(a.x,x);assert.equal(a.y,y);assert.equal(w.projectiles.length,0);assert.equal(w.match.remaining,600);assert.ok(b.hp>0);assert.equal(w.match.phase,'blackout');assert.equal(w.deploy('a',{unit:'RGM_79'}),false);
 step(w,1.9);assert.equal(w.match.phase,'drop');assert.ok(a.elevation>0&&a.elevation<=75);assert.equal(a.elevation,b.elevation);
 step(w,1.1);assert.equal(a.elevation,1);assert.equal(w.match.phase,'landing');step(w,1);assert.equal(w.match.phase,'start');assert.equal(w.match.remaining,600);
 step(w,2.5);assert.equal(w.match.phase,'active');step(w,1);assert.ok(w.match.remaining<600);assert.equal(a.unitId,'MS_06F');
});
