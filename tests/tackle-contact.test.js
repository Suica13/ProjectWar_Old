import {withEquippedTackle} from './tackle-fixture.js';
import {unitData} from '../public/catalog.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {World,TUNING,weaponTuning,movementVelocity} from '../public/simulation.js';
const data=withEquippedTackle();
test('tackle stops at first body contact without hitting a further target',()=>{
 const w=new World(data,false),a=w.add('a',false,500,1600),far=w.add('far',false,900,1600),near=w.add('near',false,650,1600);
 a.angle=0;far.team=near.team=1;near.hp=far.hp=100000;near.shield=0;
 a.slot=unitData(data,a).weapons.findIndex(w=>w.actionWeapon);a.input.slot=a.slot;w.input(a.id,{slot:a.slot,fire:true,aim:0});
 for(let i=0;i<60;i++){w.step(1/60);if(!a.attack)break}
 assert.equal(a.attack,null);assert.equal(a.boosting,false);assert.ok(a.moveVX>0);assert.equal(a.heat,115);
 assert.ok(near.hp<100000);assert.equal(far.hp,100000);
 assert.ok(Math.abs(near.x-a.x-TUNING.radius*2)<.01);
 const vx=a.moveVX;for(let i=0;i<10;i++)w.step(1/60);assert.ok(a.moveVX<vx);
});
test('body contact with an ally stops tackle without friendly damage',()=>{
 const w=new World(data,false),a=w.add('a',false,500,1600),b=w.add('b',false,590,1600);a.angle=0;b.team=a.team;
 const hp=b.hp;a.slot=unitData(data,a).weapons.findIndex(w=>w.actionWeapon);a.input.slot=a.slot;w.input(a.id,{slot:a.slot,fire:true,aim:0});for(let i=0;i<60;i++){w.step(1/60);if(!a.attack)break}
 assert.equal(a.attack,null);assert.equal(a.overheated,true);assert.equal(b.hp,hp);
});
test('a target outside the body collider is not hit by the old melee cone',()=>{
 const w=new World(data,false),a=w.add('a',false,500,1600),b=w.add('b',false,650,1680);a.angle=0;b.team=1;const hp=b.hp;
 a.slot=unitData(data,a).weapons.findIndex(w=>w.actionWeapon);a.input.slot=a.slot;w.input(a.id,{slot:a.slot,fire:true,aim:0});for(let i=0;i<65;i++)w.step(1/60);assert.equal(b.hp,hp);
});
test('tackle consumes boost immediately and starts at ignition peak with fast acceleration',()=>{
 const w=new World(data,false),a=w.add('a',false,500,1600);a.angle=0;a.boosting=true;a.boostAge=5;a.boostHeld=true;
 a.slot=unitData(data,a).weapons.findIndex(w=>w.actionWeapon);a.input.slot=a.slot;w.input(a.id,{x:1,boost:true,slot:a.slot,fire:true,aim:0});w.step(1/60);
 assert.equal(a.boostAge,0);assert.equal(a.heat,data.unit.boostCapacity);assert.ok(a.overheated);assert.equal(w.events.filter(e=>e.type==='boostStart').length,1);
 const initial=movementVelocity(data.unit,a,{x:1,y:0}).x;
 for(let i=0;i<6;i++)w.step(1/60);
 assert.ok(a.moveVX>initial*1.3);
});
test('melee hits inside the reduced radius and misses the former outer ten percent',()=>{
 const range=(weaponTuning(data,0).range*1.35+TUNING.radius)*.9;
 for(const [distance,hit] of [[range-2,true],[range+2,false]]){
  const w=new World(data,false),a=w.add('a',false,500,1600),b=w.add('b',false,500+distance,1600);a.angle=0;b.team=1;b.shield=0;const hp=b.hp;
  a.slot=0;a.clipStart=0;a.attack={slot:0,comboIndex:0,hitAt:0,hitStart:0,hitEnd:1,endAt:1,hitIds:[],angle:0,lungeDistance:0,lungeEnd:1};
  w.step(1/60);assert.equal(b.hp<hp,hit);
 }
});

test('tackle damages first building and coasts after duration expiry',()=>{
 const obstacle={id:'asteroid-test',x:650,y:1000,width:80,height:80,angle:0,hp:100000};
 const map={width:5000,height:5000,obstacles:[obstacle],points:[],spawns:[{x:500,y:1000},{x:4000,y:4000}]};
 const w=new World(data,false,map),a=w.add('a',false,500,1000);a.angle=0;a.slot=unitData(data,a).weapons.findIndex(w=>w.actionWeapon);a.input.slot=a.slot;w.input(a.id,{slot:a.slot,fire:true,aim:0});for(let i=0;i<80;i++)w.step(1/60);assert.ok(w.map.obstacles[0].hp<100000);assert.equal(a.attack,null);assert.ok(a.x<=578.01);
 const empty=new World(data,false,{...map,obstacles:[]}),b=empty.add('b',false,500,1000);b.angle=0;b.slot=unitData(data,b).weapons.findIndex(w=>w.actionWeapon);b.input.slot=b.slot;empty.input(b.id,{slot:b.slot,fire:true,aim:0});for(let i=0;i<80;i++){empty.step(1/60);if(!b.attack)break;}const x=b.x,v=b.moveVX;assert.ok(v>0);empty.step(1/60);assert.ok(b.x>x);assert.ok(b.moveVX<v);
});
test('melee can destroy an asteroid and tackle pose overrides entry and scope',async()=>{
 const {SPACE_MAP}=await import('../public/space-map.js'),{actorLocalPose,sample,localizePose}=await import('../public/skeleton.js');
 const map=structuredClone(SPACE_MAP);map.obstacles=[{...map.obstacles[0],x:650,y:1000,width:80,height:80,angle:0,hp:1}];const w=new World(data,false,map),a=w.add('a',false,550,1000);a.angle=0;w.input(a.id,{slot:0,fire:true,aim:0});for(let i=0;i<90;i++)w.step(1/60);assert.equal(w.map.obstacles[0].hp,0);
 Object.assign(a,{attack:{skill:true},clipStart:0,hp:100,entryActive:true,entryAnimationStart:0,scoped:true,charging:true});assert.deepEqual(actorLocalPose(data,a,.2),actorLocalPose(data,{...a,entryActive:false,scoped:false,charging:false},.2));
});
