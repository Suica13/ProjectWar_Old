import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {recoverAtHeadquarters} from '../public/headquarters.js';import {baseZoneRadius} from '../public/map-markers.js';import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {LocalMotion} from '../public/network-motion.js';import {receivePilot} from '../public/pilot-sync.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('space early GM matches ground GM while retaining adaptability and released status',()=>{const a=unitData(data,'RGM_79_G_SPACE').unit,b=unitData(data,'RGM_79_G').unit;assert.equal(a.wip,false);for(const k of ['hp','en','cost'])assert.equal(a.stats[k],b.stats[k]);assert.deepEqual(a.stats.adaptability,{ground:75,space:90,water:25,air:10,atmosphere:0});for(const k of ['moveSpeed','boostSpeed','moveRotateSpeed','boostRotateSpeed'])assert.equal(a.mobility[k],b.mobility[k]);});
test('HQ recovery waits three seconds, resets on activity/exit, caps and excludes enemies/dead',()=>{
 const map={bases:[{owner:0,x:0,y:0,radius:200}]},world={map,time:0},a={team:0,unitId:'x',x:450,y:0,hp:500,en:0,input:{}},unit={stats:{hp:1000,en:100}};assert.equal(baseZoneRadius(map,map.bases[0]),500);
 const tick=()=>{world.time++;recoverAtHeadquarters(world,a,unit,1);};for(let i=0;i<3;i++)tick();assert.equal(a.hp,500);tick();assert.equal(a.hp,550);assert.equal(a.en,10);
 a.input.fire=true;tick();a.input={};for(let i=0;i<3;i++)tick();assert.equal(a.hp,550);tick();assert.equal(a.hp,600);
 a.x=501;tick();a.x=450;tick();assert.equal(a.hp,600);a.team=1;for(let i=0;i<5;i++)tick();assert.equal(a.hp,600);a.team=0;a.hp=0;tick();assert.equal(a.hp,0);a.hp=999;a.en=99;for(let i=0;i<4;i++)tick();assert.equal(a.hp,1000);assert.equal(a.en,100);
});
test('server EN recovery survives pilot upload and applies once to local client',()=>{
 const world=new World(data,false),a=world.add('a',false,1000,1000);a.en=100;const local=new LocalMotion({...data,battleMap:null});local.accept(world.snapshot(),'a',0);a.en=150;a.hqEnergyGranted=50;
 assert.ok(receivePilot(world,'a',local.packet('a')));assert.equal(a.en,150);
 local.accept(world.snapshot(),'a',20);assert.equal(local.render(a,20).en,150);local.accept(world.snapshot(),'a',40);assert.equal(local.render(a,40).en,150);
});
