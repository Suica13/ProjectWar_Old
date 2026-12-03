import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {World} from '../public/simulation.js';
import {randomBot} from '../public/ai.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
function setup(){const w=new World(data,false),a=w.add('a',false,1000,1600,'RGM_79_G'),b=w.add('b',false,500,1600);a.team=1;b.team=0;a.angle=Math.PI;b.angle=0;w.emit(a,6);const p=w.projectiles[0];p.x=600;p.y=1600;p.speed=0;return {w,a,b,p};}
test('missiles have 100 HP, vulcan intercepts, ordinary bullets do not',()=>{
 for(const slot of [2,3]){const {w,b,p}=setup();assert.equal(p.hp,100);w.emit(b,slot);const bullet=w.projectiles.at(-1);bullet.x=550;bullet.y=1600;bullet.angle=0;bullet.speed=6000;const hp=b.hp;w.step(1/60);
 assert.equal(w.projectiles.includes(p),slot!==2);assert.equal(b.hp,hp);if(slot===2)assert.ok(w.events.some(e=>e.type==='hit'&&e.x===600));}
});
test('active melee intercepts hostile missiles but cannot cut through buildings or allies',()=>{
 for(const mode of ['enemy','friendly','wall']){
  const {w,a,b,p}=setup();if(mode==='friendly')a.team=b.team;
  if(mode==='wall')w.map={width:3200,height:3200,obstacles:[{x:550,y:1600,width:20,height:200,angle:0,hp:20000}]};
  b.slot=0;b.clipStart=0;b.attack={slot:0,comboIndex:0,emitted:true,hitAt:0,hitStart:0,hitEnd:1,endAt:1,hitIds:[],angle:0,lungeDistance:0,lungeEnd:1};
  w.step(1/60);assert.equal(p.intercepted===true,mode==='enemy');
 }
});
test('missed beam rounds play impact effects at lifetime end without dealing damage',()=>{
 const w=new World(data,false),a=w.add('a',false,800,1600);w.emit(a,1);const p=w.projectiles[0];p.life=.001;const hp=a.hp;w.step(1/60);
 assert.equal(w.projectiles.length,0);assert.equal(a.hp,hp);assert.equal(w.events.filter(e=>e.type==='hit').length,1);
});
test('AI names use random Normal tags rather than growing serial suffixes',()=>{
 for(let n=0;n<100;n++){const b=randomBot(data,100000+n);assert.match(b.name,/^AI-Normal\[[A-Z][0-9]{2}\]$/);assert.equal(b.difficulty,'normal');}
});
test('missile-driven queries preserve projectile order and fallback after an earlier interception',()=>{
 const {w,b,p}=setup(),second={...p,id:p.id+100};
 w.emit(b,2);const firstRound=w.projectiles.at(-1);w.emit(b,2);const secondRound=w.projectiles.at(-1);
 for(const round of [firstRound,secondRound])Object.assign(round,{x:550,y:1600,angle:0,speed:6000});
 w.projectiles=[p,second,firstRound,secondRound];w.step(1/60);
 assert.equal(p.intercepted,true);assert.equal(second.intercepted,true);
 assert.equal(firstRound.life,0);assert.equal(secondRound.life,0);
});
test('missile-specific machine gun eligibility works and repeated classes do not duplicate damage',()=>{
 const copy=structuredClone(data);copy.roster.RGM_79_G.weapons[6].projectile.interceptedBy=['machine_gun','machine_gun'];
 const w=new World(copy,false),a=w.add('a',false,1000,1600,'RGM_79_G'),b=w.add('b',false,500,1600);a.team=1;b.team=0;
 w.emit(a,6);const missile=w.projectiles[0];Object.assign(missile,{x:600,y:1600,speed:0,hp:100000});
 w.emit(b,3);const round=w.projectiles.at(-1);Object.assign(round,{x:550,y:1600,angle:0,speed:6000});
 w.step(1/60);assert.equal(round.life,0);assert.equal(missile.hp,100000-Object.values(copy.weapons[3].damageComponents).reduce((a,b)=>a+b,0));
});
