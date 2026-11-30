import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
import {equipmentFor} from '../public/editor-model.js';import {unitData} from '../public/catalog.js';
import {World,cleanInput} from '../public/simulation.js';import {actorLocalPose,originalPose,muzzlePosition,visible} from '../public/skeleton.js';import {pilotState} from '../public/pilot-sync.js';import {eventEffects} from '../public/effects.js';
const source=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
const step=(w,n)=>{for(let i=0;i<n;i++)w.step(1/60);};
function setup(data=structuredClone(source)){const w=new World(data,false),a=w.add('a',false,1000,1000,'RGM_79');w.equip(a,{unit:'RGM_79',kit:'beam_spray'});a.angle=0;w.muzzle=(a,s)=>muzzlePosition(data,a,s,w.time);return{w,a,m:unitData(data,a)};}
test('two melee weapons compile into distinct slots and the second swings, damages and renders its own effects',()=>{
 const armory=readArmory(),c=armory.units.RGM_79,rows=equipmentFor(armory,'RGM_79','beam_spray');
 const key='EF_BeamSaber_AF';assert.ok(armory.weapons[key]);
 for(let i=rows.length-1;i>=0;i--)if(rows[i].role==='primary'&&rows[i].order>=3)rows.splice(i,1);
 rows.push({key,role:'primary',order:3});c.kitEquipment={beam_spray:rows};const data=compileArmaments(source,armory),{w,a,m}=setup(data),slot=m.kitMainSlots.beam_spray[2];
 assert.ok(slot>0);assert.equal(m.weapons[slot].id,armory.weapons[key].weapon.id);assert.equal(cleanInput({slot}).slot,slot);
 a.slot=slot;a.input.slot=slot;const b=w.add('b',false,1090,1000,'RGM_79');b.team=1;const hp=b.hp;
 w.input(a.id,{slot,fire:true,aim:0});step(w,1);assert.equal(a.attack.slot,slot);assert.ok(a.attack.endAt-w.time>.1);assert.ok(visible(m.unit.layers.find(l=>l.visibleWhen?.heldWeapon===m.weapons[slot].id),a,m,w.time));
 step(w,45);assert.ok(b.hp<hp);const fire=w.events.find(e=>e.type==='fire'&&e.actor===a.id&&e.slot===slot);assert.ok(fire);assert.deepEqual(eventEffects(data,fire),m.weapons[slot].combos[fire.comboIndex].swingEffects||[]);
 assert.ok(Object.values(actorLocalPose(data,a,w.time)).every(v=>typeof v!=='object'||Object.values(v).every(Number.isFinite)));
});
test('secondary reload and burst do not block primary shots or replace their pose',()=>{
 const{w,a,m}=setup(),sub=a.secondarySlot;Object.assign(m.weapons[sub],{infiniteAmmo:false,reloadEnergy:0});m.weapons[sub].tuning={...m.weapons[sub].tuning,magazine:2,reload:2};a.ammo[sub]=0;
 w.input(a.id,{slot:a.slot,fire:true,secondary:true,aim:0});step(w,20);assert.ok(a.secondaryReload>0);assert.equal(a.reload,0);assert.ok(w.events.some(e=>e.type==='fire'&&e.slot===a.slot));
 a.secondaryClip=m.weapons[sub].clip;a.secondaryClipStart=w.time-.1;a.secondaryClipUntil=w.time+2;
 assert.deepEqual(actorLocalPose(m,a,w.time),actorLocalPose(m,{...a,secondaryClipUntil:0},w.time));
 step(w,130);assert.equal(a.ammo[sub],2);assert.equal(a.secondaryReload,0);
});
test('primary and secondary can fire together without sharing barrel or cooldown state',()=>{
 const{w,a}=setup(),events=[],event=w.event.bind(w);w.event=(type,body)=>{events.push({type,...body});return event(type,body);};w.input(a.id,{slot:a.slot,fire:true,secondary:true,aim:0});step(w,180);
 assert.equal(events.filter(e=>e.type==='fire'&&e.secondary).length,16);assert.ok(events.some(e=>e.type==='fire'&&!e.secondary));assert.ok(a.primaryBarrel<=2);
});
test('scoping holds a stable shooting pose beyond shot hold and is synchronized',()=>{
 const{w,a,m}=setup();m.weapons[a.slot].category='sniper';w.input(a.id,{slot:a.slot,scoped:true,aim:0});step(w,5);assert.equal(a.scoped,true);
 const held=originalPose(m,a,w.time);assert.deepEqual(originalPose(m,a,w.time+10),held);assert.notDeepEqual(originalPose(m,{...a,scoped:false},w.time),held);assert.equal(pilotState(a).scoped,true);
 w.input(a.id,{slot:a.slot,scoped:false,aim:0});step(w,1);assert.equal(a.scoped,false);
});
