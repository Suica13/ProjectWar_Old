import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {World} from '../public/simulation.js';import {botInput} from '../public/ai.js';import {unitData} from '../public/catalog.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('missile AI acquires and fires guided volleys at its ranged combat distance',()=>{
 const w=new World(data,false),a=w.add('missile-bot',true,1000,1000),b=w.add('enemy',false,2200,1000);a.team=1;b.team=0;w.equip(a,{unit:'RGM_79_G',kit:'missile_launcher'});a.aiTimer=0;botInput(w,a,unitData(data,a));a.aiStyle.personality='ranged';a.aiStyle.range=.8;
 let guided=0;const emit=w.emit.bind(w);w.emit=(...args)=>{emit(...args);guided+=w.projectiles.filter(p=>p.owner===a.id&&p.target===b.id).length;};
 for(let i=0;i<720&&!guided;i++)w.step(1/60);assert.ok(guided>0);
});
test('AI dodges away from hostile cannon landing area with delayed probabilistic decision',()=>{
 const w=new World(data,false),a=w.add('bot',true,1000,1000),b=w.add('enemy',false,2200,1000);a.team=1;b.team=0;const model=unitData(data,a);botInput(w,a,model);a.aiStyle.dodgeChance=1;a.aiStyle.reaction=.2;
 w.projectiles=[{id:777,owner:b.id,unitId:'RGM_79_G',slot:5,x:1500,y:1500,angle:0,speed:1080,life:.8,groundTarget:{x:1030,y:1000}}];
 botInput(w,a,model);assert.ok(!a.aiDodgeVector);w.time+=.21;const input=botInput(w,a,model);assert.ok(input.x<-.9);assert.ok(input.boost);assert.ok(a.aiDodgeUntil>w.time);
 a.aiDodgeUntil=0;a.aiDodgeReady=0;a.aiDodgeDecisions={};a.aiStyle.dodgeChance=0;botInput(w,a,model);w.time+=.3;botInput(w,a,model);assert.equal(a.aiDodgeUntil,0);
});
