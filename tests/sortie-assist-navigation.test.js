import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {World} from '../public/simulation.js';
import {loadoutCost} from '../public/catalog.js';
import {botInput} from '../public/ai.js';
import {resolveMapCollision,mapMovementRayHit} from '../public/battle-map.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('assist awards half victim COST once and excludes killer and friendly damage',()=>{
 const w=new World(data,false),a=w.add('helper'),b=w.add('killer'),v=w.add('victim'),friendly=w.add('friendly');v.team=1;friendly.team=1;v.hp=100;v.shield=0;
 const hit={...data.weapons[1],trueDamage:10,nativePayload:{DpDamage:0}};
 w.damage(v,friendly,hit,0);w.damage(v,a,hit,0);w.damage(v,a,hit,0);w.damage(v,b,{...hit,trueDamage:100},0);
 assert.equal(a.assists,1);assert.equal(a.score,loadoutCost(data,v)/2);assert.equal(b.score,loadoutCost(data,v));assert.equal(b.assists,0);assert.equal(friendly.assists,0);assert.equal(friendly.score||0,0);
 w.damage(v,a,hit,0);assert.equal(a.assists,1);assert.equal(w.events.filter(e=>e.type==='assist').length,1);
 assert.equal(w.snapshot().actors.find(x=>x.id===a.id).assists,1);
});
test('capture radius doubles without mutating source map',()=>{
 const map={width:2000,height:2000,obstacles:[],points:[{id:'p',x:1000,y:1000,radius:100}],spawns:[{x:100,y:100},{x:1900,y:1900}]};
 const w=new World(data,false,map),a=w.add('pilot',false,1150,1000);assert.equal(w.points[0].radius,200);assert.equal(map.points[0].radius,100);
 for(let i=0;i<510;i++)w.step(1/60);assert.equal(w.points[0].owner,a.team);
});
test('AI routes its full body around a blocking building instead of oscillating at the wall',()=>{
 const map={width:1400,height:1200,obstacles:[{id:'wall',x:700,y:600,width:200,height:600,angle:0,hp:20000}],points:[{id:'p',x:1200,y:600,radius:60}],spawns:[{x:180,y:600},{x:1200,y:1050}]};
 const w=new World(data,false,map),a=w.add('pilot',false,180,600);a.team=0;
 assert.notEqual(mapMovementRayHit(w.map,180,600,1200,600,32),Infinity);
 for(let i=0;i<1500;i++){w.time+=1/60;w.aiPathBudget=4;const input=botInput(w,a,data);a.x+=input.x*160/60;a.y+=input.y*160/60;resolveMapCollision(w.map,a);}
 assert.ok(Math.hypot(a.x-1200,a.y-600)<100,JSON.stringify({x:a.x,y:a.y,path:a.aiPath}));
});
