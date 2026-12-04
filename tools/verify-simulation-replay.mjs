import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const reference=process.argv[2];
assert.ok(reference,'Pass a reference public directory');
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
const variants=await Promise.all([reference,'public'].map(async dir=>{
 const src=name=>pathToFileURL(path.resolve(dir,name));
 const [{World},{TrainingWorld},{NEWCITY_MAP:map}]=await Promise.all([import(src('simulation.js')),import(src('training-world.js')),import(src('newcity-map.js'))]);
 return {World,TrainingWorld,map};
}));
function trial({World,TrainingWorld,map},count){
 let seed=1723;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const idle=count===20,world=idle?new TrainingWorld({...data,battleMap:map},'pilot',{unit:'RGM_79_G'},'Pilot'):new World(data,false,map);
 if(idle){
  world.deploy('pilot',{unit:'RGM_79_G'});while(world.actors.size<count)world.spawnEnemy('RGM_79',false);
 }else{
  world.aiSeed=123;world.match.phase='active';const models=['RGM_79_G','MS_06F','MS_09','EMS_10'];
  for(let i=0;i<count;i++){const a=world.add('a'+i,true,map.width/2+(i%10-5)*86,map.height/2+(Math.floor(i/10)-4)*92,models[i%4]);a.team=i%2;a.hp=1e9;}
 }
 const times=[],hash=createHash('sha256');let shots=0;const ticks=600;
 for(let tick=0;tick<ticks;tick++){
  const t=performance.now();world.step(1/60);times.push(performance.now()-t);
  if(tick%6===0||tick===ticks-1)hash.update(JSON.stringify(world.snapshot()));
  shots=Math.max(shots,world.projectiles.length);
 }
 times.sort((a,b)=>a-b);
 return {ticks,hash:hash.digest('hex'),meanStepMs:times.reduce((a,b)=>a+b)/ticks,p95StepMs:times[Math.ceil(ticks*.95)-1],maxProjectiles:shots};
}
const results=[];
for(const count of [20,50,100]){
 const samples=[0,1,1,0].map(i=>({variant:i?'candidate':'reference',...trial(variants[i],count)}));
 results.push({count,samples});console.log(JSON.stringify(results.at(-1)));
 assert.ok(samples.every(r=>r.hash===samples[0].hash),'Simulation drift at '+count+' actors');
}

