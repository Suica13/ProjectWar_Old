import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {TrainingWorld} from '../public/training.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('training starts active with three stationary GM targets and no introduction',()=>{
 const w=new TrainingWorld(data,'pilot',{unit:'RGM_79_G'},'Pilot');assert.equal(w.match.phase,'active');assert.equal(w.match.introElapsed,undefined);
 assert.equal(w.actors.get('pilot').awaitingSortie,true);w.deploy('pilot',{unit:'RGM_79_G'});
 const targets=[...w.actors.values()].filter(a=>a.team===1);assert.equal(targets.length,3);assert.ok(targets.every(a=>a.unitId==='RGM_79'&&!a.bot&&!a.trainingActive));
 const start=targets.map(a=>[a.x,a.y]);for(let i=0;i<120;i++)w.step(1/60);
 targets.forEach((a,i)=>{assert.deepEqual([a.x,a.y],start[i]);assert.equal(a.attack,null);});
 w.match.remaining=0;w.match.gauge=[0,0];w.step(1/60);assert.equal(w.match.ended,false);
});
test('switching replaces state in place without deployment and AI can be toggled',()=>{
 const w=new TrainingWorld(data,'pilot',{unit:'RGM_79_G'},'Pilot'),old=w.actors.get('pilot'),pos=[old.x,old.y];old.hp=0;old.en=0;old.stun='stagger';old.reload=3;
 const a=w.switchPlayer('RX_78_2');assert.equal(a.unitId,'RX_78_2');assert.deepEqual([a.x,a.y],pos);assert.ok(a.hp>0&&a.en>0);assert.equal(a.stun,null);assert.equal(a.reload,0);assert.equal(a.entryActive,false);assert.equal(a.elevation,0);
 const enemy=w.spawnEnemy('MS_09',true);assert.equal(enemy.bot,true);w.setActive(enemy.id,false);assert.equal(enemy.bot,false);assert.equal(enemy.input.fire,false);w.setActive(enemy.id,true);assert.equal(enemy.bot,true);
});

test('applying edited configuration resets live resources and stale shots while keeping targets and teams',async()=>{
 const {clearUnitCache}=await import('../public/catalog.js');const copy=structuredClone(data),w=new TrainingWorld(copy,'pilot',{unit:'RGM_79'},'Pilot');
 w.deploy('pilot',{unit:'RGM_79'});
 const before=[...w.actors.values()].map(a=>({id:a.id,x:a.x,y:a.y,team:a.team}));w.setActive(before[1].id,true);
 copy.unit.stats.hp=43210;copy.unit.stats.en=900;clearUnitCache(copy);w.projectiles.push({owner:'pilot',slot:99});w.events.push({id:1,type:'fire'});
 w.applyConfiguration();assert.equal(w.projectiles.length,0);assert.equal(w.events.length,0);
 for(const row of before){const a=w.actors.get(row.id);assert.equal(a.hp,43210);assert.equal(a.en,900);assert.deepEqual({id:a.id,x:a.x,y:a.y,team:a.team},row);assert.equal(a.entryActive,false);assert.equal(a.input.fire,false);}
 assert.equal(w.actors.get(before[1].id).bot,true);assert.equal(w.actors.get(before[2].id).bot,false);
});

test('training death waits for presentation, clears cooldown and never respawns killed AI',()=>{
 const w=new TrainingWorld(data,'pilot',{unit:'RGM_79'},'Pilot');w.deploy('pilot',{unit:'RGM_79'});
 const a=w.actors.get('pilot'),enemy=[...w.actors.values()].find(a=>a.team===1);
 for(const target of [a,enemy])Object.assign(target,{hp:0,deathPending:true,exploded:false,explosionAt:w.time+data.presentation.deathDelay,clipStart:w.time,dead:10,awaitingSortie:true,unitReadyAt:{0:999}});
 enemy.bot=true;w.step(.01);assert.ok(a.dead>0);assert.ok(w.actors.has(enemy.id));assert.equal(w.deploy(a.id,{unit:'RGM_79'}),false);
 let elapsed=0;while(a.dead>0&&elapsed<10){w.step(1/60);elapsed+=1/60;}
 assert.ok(elapsed<10);assert.ok(w.deathFinished(a));assert.deepEqual(a.unitReadyAt,{});assert.equal(w.actors.has(enemy.id),false);
 assert.equal(w.deploy(a.id,{unit:'RGM_79'}),true);assert.equal(a.entryActive,false);assert.equal(a.elevation,0);
});
test('training spawns at numbered bases and capture points',()=>{
 const w=new TrainingWorld(data,'pilot',{unit:'RGM_79'},'Pilot');w.deploy('pilot',{unit:'RGM_79'});
 for(const p of w.spawnPoints()){const a=w.spawnEnemy('RGM_79',false,p.id);assert.ok(a);assert.ok(Math.hypot(a.x-p.x,a.y-p.y)<900,p.id);}
});
