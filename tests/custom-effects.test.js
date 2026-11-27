import {GroundParticles} from "../public/ground-particles.js";
﻿import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {deathTransitionState,drawDeathTransition} from '../public/death-transition.js';import {CombatEffects} from '../public/effects.js';import {Spectator} from '../public/spectator.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('death static plays once after explosion, holds black two seconds and switches camera during fade',()=>{const me={id:'me',unitId:data.unit.id,hp:0,exploded:false,explosionAt:10,clipStart:8,team:0,x:10,y:10},ally={id:'ally',hp:10,team:0,x:100,y:100},s=new Spectator();assert.equal(deathTransitionState(data,me,10).canSpectate,false);me.exploded=true;assert.equal(deathTransitionState(data,me,9.9).frame,null);assert.equal(deathTransitionState(data,me,10).frame,0);assert.equal(deathTransitionState(data,me,11.79).frame,17);assert.equal(deathTransitionState(data,me,11.8).frame,null);assert.equal(deathTransitionState(data,me,13.79).darkness,1);assert.equal(s.view(data,me,[me,ally],13.79).x,10);assert.equal(s.view(data,me,[me,ally],13.81).x,100);assert.ok(deathTransitionState(data,me,14.1).darkness<1);assert.equal(deathTransitionState(data,me,14.61).finished,true);me.hp=10;assert.equal(deathTransitionState(data,me,15),null);});

test('procedural sparks emit only on ground/air edges and remain in world space',()=>{const fx=new GroundParticles(),a={id:'a',hp:1,x:100,y:200,angle:0,elevation:0,boosting:false};fx.update([a],0);a.boosting=true;fx.update([a],.1);assert.equal(fx.particles.length,0);a.elevation=1;fx.update([a],.2);assert.equal(fx.particles.length,36);const x=fx.particles[0].x;a.x+=100;fx.update([a],.21);assert.equal(fx.particles.length,36);assert.equal(fx.particles[0].x,x);a.elevation=0;fx.update([a],.22);assert.equal(fx.particles.length,84);fx.update([a],1);assert.equal(fx.particles.length,0);});
test('particle toggle clears immediately and does not replay past transitions',()=>{const fx=new GroundParticles(),a={id:'a',hp:1,x:0,y:0,elevation:0};fx.update([a],0);a.elevation=8;fx.update([a],.1);assert.ok(fx.particles.length);fx.update([a],.2,false);assert.equal(fx.particles.length,0);fx.update([a],.3,true);assert.equal(fx.particles.length,0);for(let i=0;i<100;i++)fx.emit(a,.4,true);assert.equal(fx.particles.length,640);fx.clear();assert.equal(fx.motion.size,0);assert.equal(fx.particles.length,0);assert.equal(data.effects.Ground_Spark_Start,undefined);});

test('sparks spread in separate front/rear double waves and retain delayed particles',()=>{const fx=new GroundParticles();fx.emit({x:0,y:0,angle:0},0,true);assert.deepEqual(new Set(fx.particles.map(p=>p.rear)),new Set([false,true]));assert.deepEqual(new Set(fx.particles.map(p=>p.wave)),new Set([0,1]));assert.ok(fx.particles.filter(p=>!p.rear).every(p=>p.vx>0));assert.ok(fx.particles.filter(p=>p.rear).every(p=>p.vx<0));fx.update([],0);assert.equal(fx.particles.length,48);});

test('ground effects render below unit sprites',()=>{const source=fs.readFileSync('public/game.js','utf8'),world=source.slice(source.indexOf('function drawWorld('));assert.ok(world.indexOf('effects.drawGround(')<world.indexOf('drawActor('));});

test('cracks fade from death before explosion and never return after blackout',()=>{
 const a={id:'local',hp:0,clipStart:8,explosionAt:10,exploded:false};
 assert.equal(deathTransitionState(data,a,7.9),null);
 assert.equal(deathTransitionState(data,a,8).crackAlpha,0);
 assert.ok(Math.abs(deathTransitionState(data,a,8.175).crackAlpha-.5)<1e-10);
 const before=deathTransitionState(data,a,9);
 assert.equal(before.crackAlpha,1);assert.equal(before.darkness,0);assert.equal(before.canSpectate,false);
 assert.ok(data.presentation.deathTransition.crackTextures.includes(before.crackTexture));
 a.exploded=true;
 assert.equal(deathTransitionState(data,a,10.5).crackTexture,before.crackTexture);
 for(const t of [11.81,13,14])assert.equal(deathTransitionState(data,a,t).crackAlpha,0);
});
test('cracks render underneath blackout and clear on revival',()=>{
 const a={id:'local',hp:0,clipStart:8,explosionAt:10,exploded:true},calls=[];
 const state=deathTransitionState(data,a,10.5),crack={width:1672},staticImage={width:13824};
 const images={[state.crackTexture]:crack,[data.presentation.deathTransition.texture]:staticImage};
 const ctx={clearRect(){calls.push('clear')},save(){},restore(){},fillRect(){calls.push('black')},drawImage(i){calls.push(i===crack?'crack':'static')}};
 drawDeathTransition(ctx,data,images,a,10.5,1920,1080);
 assert.deepEqual(calls,['clear','crack','black','static']);
 calls.length=0;drawDeathTransition(ctx,data,images,a,11.81,1920,1080);assert.deepEqual(calls,['clear','black']);
 calls.length=0;a.hp=1;assert.equal(drawDeathTransition(ctx,data,images,a,14,1920,1080),null);assert.deepEqual(calls,['clear']);
});

test('boost dust emits near ground, stays in world space and stops in air or with particles disabled',()=>{
 const fx=new GroundParticles(),a={id:'dust',hp:1,x:100,y:200,angle:0,vx:100,vy:0,elevation:8,boosting:true};
 fx.update([a],0);assert.equal(fx.dust.length,2);const x=fx.dust[0].x;
 a.x=105;fx.update([a],.02);assert.equal(fx.dust.length,2);assert.equal(fx.dust[0].x,x);
 fx.update([a],.08);assert.equal(fx.dust.length,4);
 a.entryActive=true;fx.update([a],.2);assert.equal(fx.dust.length,4);
 a.entryActive=false;a.elevation=40;fx.update([a],.3);assert.equal(fx.dust.length,4);
 a.elevation=8;a.boosting=false;fx.update([a],.4);assert.equal(fx.dust.length,4);
 fx.update([a],2);assert.equal(fx.dust.length,0);
 a.boosting=true;fx.update([a],2.1);assert.equal(fx.dust.length,2);
 fx.update([a],2.2,false);assert.equal(fx.dust.length,0);
 fx.update([a],2.3,true,()=>false);assert.equal(fx.dust.length,0);
 fx.update([a],2.4);fx.clear();assert.equal(fx.dust.length,0);
});

test('dust fills fast vertical movement continuously without bridging teleports',()=>{
 const fx=new GroundParticles(),a={id:'dust',hp:1,x:100,y:100,angle:0,elevation:8,boosting:true};
 fx.update([a],0);a.y+=80;fx.update([a],.1);
 assert.equal(fx.dust.length,10);
 for(const p of fx.dust.slice(2))assert.equal(p.angle,Math.PI/2);
 assert.ok(fx.dust.slice(2).some(p=>p.y>110&&p.y<145));
 const count=fx.dust.length;a.y+=1000;fx.update([a],.15);assert.equal(fx.dust.length,count+2);
});
