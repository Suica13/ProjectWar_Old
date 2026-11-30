import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {muzzlePosition,originalPose} from '../public/skeleton.js';import {splashRadii} from '../public/splash.js';import {drawArtilleryWarnings} from '../public/artillery.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));const step=(w,n)=>{for(let i=0;i<n;i++)w.step(1/60);};
function setup(id){const w=new World(data,false),a=w.add('a',false,1000,1000,id);w.equip(a,{unit:id});a.angle=0;w.muzzle=(a,s)=>muzzlePosition(data,a,s,w.time);return{w,a,m:unitData(data,a)};}
test('Q fires exactly sixteen alternating head rounds and holding does not repeat',()=>{
 const{w,a,m}=setup('RGM_79');a.secondarySlot=m.weapons.findIndex(w=>w.balanceTemplate==='head_vulcan_burst');const shots=[],emit=w.emit.bind(w);w.emit=(...args)=>{emit(...args);shots.push({...w.projectiles.at(-1)});};
 w.input('a',{slot:a.slot,secondary:true,aim:0});step(w,360);assert.equal(shots.length,16);assert.notEqual(shots[0].y,shots[1].y);assert.ok(Math.abs(shots[0].y-shots[2].y)<2);
});
test('Guncannon shoulder cannons emit simultaneously from distinct mounts',()=>{
 for(const id of ['RX_77_2','RX_77_3','RX_77_3D']){const{w,a,m}=setup(id),slot=m.weapons.findIndex(w=>w.balanceTemplate==='cannon_shoulder_pair');assert.ok(slot>0,id);const ammo=a.ammo[slot];w.emit(a,slot);assert.equal(w.projectiles.length,2,id);const[p,q]=w.projectiles;assert.equal(p.t,q.t);assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>10);assert.equal(a.ammo[slot],ammo-2);}
});
test('grenade crosses an enemy and detonates only at the selected ground point',()=>{
 const{w,a,m}=setup('MS_06S'),slot=m.weapons.findIndex(w=>/^Common_Grenade_/.test(w.id));assert.ok(slot>0);a.input.aimX=1500;a.input.aimY=1000;const b=w.add('b',false,1200,1000,'RGM_79');b.team=1;const hp=b.hp;
 w.emit(a,slot,true);const p=w.projectiles[0];assert.ok(p.groundTarget);const target={...p.groundTarget};const flight=p.flightRemaining;step(w,Math.floor(flight*30));assert.equal(b.hp,hp);assert.ok(w.projectiles.includes(p));step(w,Math.ceil(flight*60));assert.equal(w.projectiles.length,0);assert.deepEqual({x:p.x,y:p.y},target);
});
test('artillery warning outer radius is the damage radius and fringe damage is strengthened',()=>{
 const{w,a,m}=setup('RX_75'),slot=m.weapons.findIndex(w=>w.mortar),gun=m.weapons[slot],arcs=[];
 const ctx=new Proxy({arc:(x,y,r)=>arcs.push(r)},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
 drawArtilleryWarnings(ctx,[{id:1,artillery:true,groundTarget:{x:0,y:0},flightRemaining:2,unitId:a.unitId,slot,kit:a.kit}],data,0,1);
 assert.equal(arcs[0],splashRadii(gun).outer);assert.equal(gun.mortar.blastRadius,arcs[0]);assert.equal(gun.nativePayload.ProjectileBlastDamageModifier,.65);
});
test('dual wield draw animates both arms with a smaller reach',()=>{
 const{a,m}=setup('RX_78XX');const slot=m.weapons.findIndex(w=>/Double/.test(w.id)&&w.attack?.steps.some(s=>s.requiredParts?.includes('leftArm')));assert.ok(slot>=0);a.slot=slot;a.switchStart=0;a.switchUntil=1;
 const pose=originalPose(m,a,.3);a.switchUntil=0;const rest=originalPose(m,a,.3);
 for(const name of ['RightArm','LeftArm']){assert.notEqual(pose[name].dir,rest[name].dir);assert.ok(Math.abs(pose[name].dir-(rest[name].dir||0))<50);}
});
test('melee still hits in front and at contact but no longer sweeps far sideways',()=>{
 function hits(angle,range){const{w,a}=setup('RGM_79');const b=w.add('b',false,1000+Math.cos(angle)*range,1000+Math.sin(angle)*range,'RGM_79');b.team=1;a.slot=0;a.clipStart=0;a.attack={slot:0,hitStart:0,hitEnd:1,duration:2,windup:0,angle:0,lungeDistance:0,hitIds:[],comboIndex:0};const hp=b.hp;w.input('a',{slot:0,aim:0});step(w,1);return b.hp<hp;}
 assert.equal(hits(0,100),true);assert.equal(hits(1.45,100),false);assert.equal(hits(1.45,65),true);
});
