import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {World} from '../public/simulation.js';
import {unitData} from '../public/catalog.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
for(const stun of ['daze','down'])for(const overheated of [false,true])for(const flying of [false,true])test(`stagger cools boost: ${stun}, overheated=${overheated}, flying=${flying}`,()=>{
 const world=new World(data,false),a=world.add('p',false,1500,1500);Object.assign(a,{stun,stunUntil:10,heat:60,overheated,flying});
 const duel=unitData(data,a).unit.duel,rate=overheated?(duel.boostOverHeatRecoverSpeed??35):(duel.boostRecoverSpeed??25);
 world.step(.1);assert.ok(Math.abs(a.heat-(60-rate*.1))<1e-7);
});
test('stagger completes overheating recovery and preserves burning recovery penalty',()=>{
 const world=new World(data,false),a=world.add('p',false,1500,1500),rate=unitData(data,a).unit.duel.boostOverHeatRecoverSpeed??35;
 Object.assign(a,{stun:'down',stunUntil:10,heat:30,overheated:true,burnUntil:10});world.step(.1);assert.ok(Math.abs(a.heat-(30-rate*.025))<1e-7);
 a.heat=.01;world.step(.1);assert.equal(a.heat,0);assert.equal(a.overheated,false);
});
test('server does not double cool client owned heat; local simulation recovers it',()=>{
 const world=new World(data,false),a=world.add('p',false,1500,1500);Object.assign(a,{stun:'daze',stunUntil:10,heat:60,overheated:true,clientControlled:true});
 world.step(.1);assert.equal(a.heat,60);world.localPilotId='p';world.step(.1);assert.ok(a.heat<60);
});

test('disabled pilot packets carry recovered heat and echoes do not reset local recovery',async()=>{
 const {LocalMotion}=await import('../public/network-motion.js'),{receivePilot}=await import('../public/pilot-sync.js');
 const world=new World(data,false),a=world.add('p',false,1500,1500);world.match.phase='active';
 Object.assign(a,{stun:'daze',stunUntil:10,clip:'Common_Daze',clipStart:0,heat:60,overheated:true,clientControlled:true,deployedAt:0});
 const local=new LocalMotion(data);local.accept(world.snapshot(),'p',0);local.input('p',{aim:0},100);
 const own=local.world.actors.get('p');own.heat=42;
 const packet=local.packet('p');assert.equal(packet.state.heat,42);assert.ok(receivePilot(world,'p',packet));assert.equal(a.heat,42);
 own.heat=40;local.accept(world.snapshot(),'p',120);assert.equal(own.heat,40);
});
