import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {actorLocalPose} from '../public/skeleton.js';
import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {pilotState,receivePilot} from '../public/pilot-sync.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
function setup(id='RX_79_BD_1'){const w=new World(data,false),a=w.add('a',false,1500,1500);w.equip(a,{unit:id,kit:unitData(data,id).unit.weaponKits[0].id});return{w,a};}
function advance(w,seconds){for(let t=0;t<seconds-1e-7;t+=1/60)w.step(Math.min(1/60,seconds-t));}
test('F hold cancels under one second and automatically starts exactly once at one second',()=>{
 const {w,a}=setup();let starts=0;const event=w.event.bind(w);w.event=(type,extra)=>{if(type==='systemStart')starts++;event(type,extra);};w.input(a.id,{system:true});advance(w,.5);assert.ok(a.systemCharge>.49);assert.ok(!a.systemId);
 w.input(a.id,{});w.step(1/60);assert.equal(a.systemCharge,0);
 w.input(a.id,{system:true});advance(w,1);assert.equal(a.systemId,'EXAM');assert.equal(a.systemUntil-a.systemStartedAt,60);
 advance(w,1);assert.equal(starts,1);
 a.systemUntil=w.time+.1;advance(w,.12);assert.equal(a.systemId,null);
});
test('stun and death cancel startup, low HP ends the system without restarting on held F',()=>{
 const {w,a}=setup('RX_80PR');w.input(a.id,{system:true});advance(w,.5);a.stun='stun';a.stunUntil=w.time+2;w.step(1/60);assert.equal(a.systemCharge,0);
 a.stun=null;advance(w,1);assert.equal(a.systemId,'HADES');advance(w,59);assert.equal(a.systemId,null);assert.ok(a.hp<=unitData(data,a).unit.stats.hp*.1);advance(w,1.1);assert.equal(a.systemId,null);
 a.hp=0;w.step(1/60);assert.equal(a.flying,false);assert.equal(a.systemCharge,0);
});
test('G toggles flight once per press and fuel exhaustion forces descent',()=>{
 const {w,a}=setup('MS_07H');w.input(a.id,{flight:true});advance(w,1.5);assert.equal(a.flying,true);assert.equal(a.elevation,30);assert.ok(a.heat>0);
 w.input(a.id,{});w.step(1/60);w.input(a.id,{flight:true});w.step(1/60);assert.equal(a.flying,false);
 w.input(a.id,{});advance(w,1);w.input(a.id,{flight:true});w.step(1/60);a.heat=unitData(data,a).unit.boostCapacity-.01;w.step(1/60);assert.equal(a.flying,false);assert.equal(a.overheated,true);
});
test('ordinary units cannot activate absent abilities and system state sync shifts timestamps',()=>{
 const {w,a}=setup('RGM_79');w.input(a.id,{system:true,flight:true});advance(w,1.2);assert.ok(!a.systemId);assert.ok(!a.flying);
 const p=pilotState({systemId:'EXAM',systemStartedAt:10,systemUntil:70,systemReady:120,systemCharge:.4,flying:true},5);assert.equal(p.systemStartedAt,15);assert.equal(p.systemUntil,75);assert.equal(p.systemCharge,.4);assert.equal(p.flying,true);
});
test('system start health recovery is applied once by authority and duplicate packet is rejected',()=>{
 const {w,a}=setup();a.hp=10000;const state={...pilotState(a),systemId:'EXAM',systemStartedAt:1,systemUntil:61,systemReady:111};
 const packet={time:1,seq:1,deployedAt:a.deployedAt,state,events:[{type:'systemStart',ability:'EXAM',actor:a.id,x:a.x,y:a.y}]};
 assert.equal(receivePilot(w,a.id,packet),true);assert.equal(a.hp,10000+unitData(data,a).unit.stats.hp*.25);assert.equal(receivePilot(w,a.id,packet),false);assert.equal(a.hp,10000+unitData(data,a).unit.stats.hp*.25);
});

test('reequipping clears system and flight state',()=>{const {w,a}=setup();Object.assign(a,{systemId:'EXAM',systemStartedAt:5,systemUntil:65,systemCharge:.5,flying:true});w.equip(a,{unit:'RGM_79'});assert.equal(a.systemId,null);assert.equal(a.systemCharge,0);assert.equal(a.flying,false);});

test('system startup animation works on every imported legacy skeleton',()=>{for(const [id,model]of Object.entries(data.roster)){if(!model.unit.abilities?.some(a=>a.type==='overdrive'))continue;const {w,a}=setup(id);a.systemId=model.unit.abilities[0].id;a.systemStartedAt=1;const pose=actorLocalPose(data,a,1.4);assert.ok(Object.keys(pose).length,id);}});

test('a quick G press is retained until the next simulation step',()=>{const {w,a}=setup('MS_07H');w.input(a.id,{flight:true});w.input(a.id,{});w.step(1/60);assert.equal(a.flying,true);w.step(1/60);assert.equal(a.flying,true);});
