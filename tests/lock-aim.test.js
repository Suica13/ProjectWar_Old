import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {World,cleanInput,TUNING} from '../public/simulation.js';
import {inLockView,MIN_ZOOM} from '../public/combat-view.js';
import {botInput} from '../public/ai.js';
import {muzzlePosition} from '../public/skeleton.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('server accepts enemies beyond the old lock radius inside the furthest camera view',()=>{
 const w=new World(data,false),a=w.add('a',false,500,1600),b=w.add('b',false,2200,1600);b.team=1-a.team;
 w.input(a.id,{lock:b.id,viewX:200,viewY:0});w.step(1/60);assert.equal(a.lock,b.id);
 const pan={x:200,y:0};assert.equal(inLockView(a,{x:a.x+200+960/MIN_ZOOM+1,y:a.y},pan),false);
 assert.equal(inLockView(a,{x:a.x+200+960/MIN_ZOOM-1,y:a.y},pan),true);
 assert.ok(Number.isFinite(cleanInput({viewX:Infinity,viewY:NaN}).viewX));
});
test('AI projectiles hit a stationary unshielded player using animated muzzle aiming',()=>{
 for(const id of ['aim-one','aim-two','aim-three']){
  const w=new World(data,false),a=w.add(id,true,800,1600),b=w.add('target',false,1600,1600);
  w.aiSeed=12345;b.team=1-a.team;b.shield=0;b.hp=1000000;botInput(w,a,data);a.aiStyle.personality='ranged';
  w.muzzle=(actor,slot)=>muzzlePosition(data,actor,slot,w.time,TUNING.scale);
  const hits=new Set();
  for(let i=0;i<900;i++){w.step(1/60);for(const e of w.events)if(e.type==="hit"&&e.owner===a.id&&e.target===b.id&&e.effect!=="Cqb_Hit_1")hits.add(e.id);}
  assert.ok(hits.size>0,`${id}: ranged hits required`);
  assert.ok(b.hp<999000,`${id}: damage=${1000000-b.hp}`);
 }
});
