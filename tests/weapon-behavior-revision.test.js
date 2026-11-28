import {validateProfile} from '../public/base-ui.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
import {World} from '../public/simulation.js';import {isSniper} from '../public/sniper-scope.js';
import {updateArtillery} from '../public/artillery.js';
const data=compileArmaments(JSON.parse(fs.readFileSync('public/assets/rgm79.json')),readArmory());
test('handheld cannons collide normally, mounted cannons retain aimed ground explosion',()=>{
 for(const m of [data,...Object.values(data.roster)])for(const w of m.weapons){if(w.template==='cannon_handheld')assert.equal(w.projectile.groundTarget,false,w.id);if(m.unit.id==='RX_77_2'&&w.id==='Common_DoubleCannon')assert.equal(w.projectile.groundTarget,true,w.id);}
});
test('grenade waits for native release and starts the throw immediately',()=>{
 const m=[data,...Object.values(data.roster)].find(m=>m.weapons.some(w=>w.throwRelease));const slot=m.weapons.findIndex(w=>w.throwRelease),w=m.weapons[slot];
 assert.equal(w.throwRelease,.35);const world=new World(data,false),a=world.add('a');world.equip(a,{unit:m.unit.id,kit:m.unit.weaponKits[0].id});
 // Exercise the equipped grenade, independently from enemy AI.
 a.slot=slot;world.input('a',{slot,fire:true});world.step(.01);
 assert.equal(a.clip,w.clip);assert.equal(world.projectiles.length,0);
 for(let i=0;i<20;i++)world.step(.01);assert.equal(world.projectiles.length,0);
 for(let i=0;i<20;i++)world.step(.01);assert.ok(world.events.some(e=>e.type==='fire'));
});
test('mortar resets artillery animation for each scheduled shot',()=>{
 const m=[data,...Object.values(data.roster)].find(m=>m.weapons.some(w=>w.mortar));const slot=m.weapons.findIndex(w=>w.mortar),w=m.weapons[slot];let emissions=0;
 const a={input:{},artillery:{slot,x:100,y:0,startedAt:0,next:1,until:10,remaining:2,index:0},lastShot:{},hp:100,secondaryClipStart:0};
 const world={time:1,moveDisabled(){},emit(){emissions++;}};updateArtillery(world,a,m,.01);assert.equal(a.secondaryClipStart,1);assert.ok(emissions);assert.equal(a.secondaryClip,w.mortar.animations[0].clip);
});
test('only spray gun and light GM beam gun use beam-gun category; snipers are identified',()=>{
 for(const m of [data,...Object.values(data.roster)])for(const w of m.weapons){if(w.category==='beam_gun')assert.match(w.id,/^EF_(BeamSprayGun|BeamGun)(?:_Lv\d+)?$/);if(w.category==='sniper')assert.ok(isSniper(w));}
});

test('special native kits survive profile validation while nonexistent kits are rejected',()=>{
 const unit='MS_05SP',kit='special_ZN_LongRangeBeamSniperRifle_Sniper_Aim';const profile={version:1,unit,kit,name:'Pilot',main:1,secondary:true,loadouts:{[unit]:kit}};
 const restored=validateProfile(profile,data);assert.equal(restored.kit,kit);assert.equal(restored.loadouts[unit],kit);assert.throws(()=>validateProfile({...profile,kit:'unknown'},data));
});
