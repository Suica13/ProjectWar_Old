import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
function start({boost=true,second=false,speed=50,heat=10}={}){const d=structuredClone(data),w=new World(d,false),a=w.add('p',false,1500,1500);a.angle=0;a.slot=0;const m=unitData(d,a);m.weapons[0].boostLungeSpeedPercent=speed;m.weapons[0].boostLungeHeat=heat;if(second){m.weapons[0].combos=[m.weapons[0].combos[0],structuredClone(m.weapons[0].combos[0])];a.lastMeleeSlot=0;a.lastMeleeEnd=w.time;a.comboIndex=0;}w.input('p',{slot:0,x:1,aim:0,boost,fire:true});w.step(1/60);return {w,a,d};}
test('boost first swing adds exactly 50 percent instantaneous lunge movement',()=>{const {w,a,d}=start();assert.equal(a.attack.comboIndex,0);assert.equal(a.attack.boostLunge,true);const baseline=new World(d,false);baseline.time=w.time;const b=structuredClone(a);b.attack.boostLunge=false;baseline.actors.set('p',b);const x=a.x;w.step(1/60);baseline.step(1/60);assert.ok(b.x>x);assert.ok(Math.abs((a.x-x)/(b.x-x)-1.5)<1e-8);});
test('walking melee and second swing cannot trigger boost lunge',()=>{const walking=start({boost:false});assert.equal(walking.a.attack.boostLunge,false);const second=start({second:true});assert.equal(second.a.attack.comboIndex,1);assert.equal(second.a.attack.boostLunge,false);});
test('tackle has no new melee lunge modifier',()=>{const w=new World(data,false),a=w.add('p',false,1500,1500);w.input('p',{skill:true,boost:true,x:1,aim:0});w.step(1/60);assert.equal(a.attack.skill,true);assert.ok(!a.attack.boostLunge);});

test('weapon parameters control boost lunge speed and charge heat only once',()=>{
 const normal=start({heat:0,speed:25}),paid=start({heat:17,speed:25});assert.equal(paid.a.attack.boostLungeMultiplier,1.25);assert.ok(Math.abs(paid.a.heat-normal.a.heat-17)<1e-8);
 for(let i=0;i<5;i++){normal.w.step(1/60);paid.w.step(1/60);}assert.ok(Math.abs(paid.a.heat-normal.a.heat-17)<1e-8);
 const secondFree=start({second:true,heat:0}),secondPaid=start({second:true,heat:17});assert.equal(secondPaid.a.heat,secondFree.a.heat);
});
test('lunge heat reaches capacity and immediately overheats without cancelling the swing',()=>{const {a,d}=start({heat:10000});assert.equal(a.heat,d.unit.boostCapacity);assert.equal(a.overheated,true);assert.equal(a.boosting,false);assert.ok(a.attack.boostLunge);assert.equal(a.attack.boostLungeMultiplier,1.5);});
