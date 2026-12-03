import fs from 'node:fs';import {performance} from 'node:perf_hooks';import crypto from 'node:crypto';const {World}=await import(process.env.STRESS_SOURCE|| (process.env.STRESS_BASELINE?'../tmp/performance/baseline-public/simulation.js':'../public/simulation.js'));import {unitData} from '../public/catalog.js';import {NEWCITY_MAP} from '../public/newcity-map.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),tag=process.argv[2]||'current';const rows=[];
for(const scenario of ['dense-ai','spread-ai','melee','missiles','explosions']){
 let seed=123;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);const trace=crypto.createHash('sha256');
 const world=new World(data,false,NEWCITY_MAP);world.aiSeed=123;world.profileAI={};world.finishMatch=()=>{};
 const actors=Array.from({length:50},(_,i)=>{const a=world.add('stress'+i,/ai/.test(scenario)&&i>0,NEWCITY_MAP.width/2+(i%10-5)*(scenario==='spread-ai'?600:80),NEWCITY_MAP.height/2+(Math.floor(i/10)-2)*(scenario==='spread-ai'?600:80),'RGM_79_G');a.team=i%2;a.hp=1e9;a.en=1e9;return a;});
 const m=unitData(data,actors[0]),gun=m.weapons.findIndex(w=>w.projectile&&!w.mortar&&w.type!=='melee'&&w.category!=='missile'),rocket=m.weapons.findIndex(w=>w.category==='bazooka');
 const times=[],counts=[];let serial=100000;
 for(let tick=0;tick<240;tick++){
  if(scenario==='melee')for(const a of actors){const enemy=actors.find(b=>b.team!==a.team);world.input(a.id,{x:0,y:0,aim:Math.atan2(enemy.y-a.y,enemy.x-a.x),fire:true,slot:0});}
  if((scenario==='missiles'||scenario==='explosions')&&tick%12===0){for(let i=0;i<200;i++){const a=actors[i%50],slot=scenario==='explosions'||i%4===0?rocket:gun;world.projectiles.push({id:++serial,owner:a.id,team:a.team,unitId:a.unitId,kit:a.kit,slot,x:a.x+(i%7-3)*30,y:a.y+(i%11-5)*30,angle:i*2.399,speed:700,life:.8,t:world.time,hp:scenario==='missiles'&&i%4===0?100:undefined,elevation:1,initialElevation:1,chargeMultiplier:1});}}
  const t=performance.now();world.step(1/60);const stepMs=performance.now()-t;trace.update(JSON.stringify({actors:[...world.actors.values()].map(a=>[a.id,a.x,a.y,a.hp,a.dp,a.shield,a.stun,a.ammo]),projectiles:world.projectiles,events:world.events},(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).filter(([,value])=>value!==undefined).sort(([a],[b])=>a.localeCompare(b))):v));if(tick>=40){times.push(stepMs);counts.push(world.projectiles.length);}
 }
 times.sort((a,b)=>a-b);rows.push({scenario,trace:trace.digest("hex"),mean:times.reduce((a,b)=>a+b,0)/times.length,p95:times[Math.floor(times.length*.95)],max:times.at(-1),projectilesMax:Math.max(...counts),ai:world.profileAI});
}
fs.mkdirSync('tmp/performance',{recursive:true});fs.writeFileSync('tmp/performance/combat-'+tag+'.json',JSON.stringify(rows,null,2));console.log(JSON.stringify(rows));
