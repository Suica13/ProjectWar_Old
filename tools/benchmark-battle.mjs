import fs from 'node:fs';import {performance} from 'node:perf_hooks';import {World} from '../public/simulation.js';import {flightDelta} from '../public/state-stream.js';
import {benchmarkWorld,stats} from './battle-fixture.js';
if(process.argv[1]?.endsWith('benchmark-battle.mjs')){
 const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),results=[];
 for(const [name,large,dense]of [['city-50v50',false,true],['large-50v50',true,false],['large-dense-50v50',true,true]]){
  const world=benchmarkWorld(data,large,dense),start=performance.now();world.step(1/60);const firstStepMs=performance.now()-start;for(let i=0;i<30;i++)world.step(1/60);
  const times=[],wire=[],encoding=[];let prior=JSON.parse(JSON.stringify(world.snapshot())),maxProjectiles=0;
  for(let i=0;i<180;i++){const begin=performance.now();world.step(1/60);times.push(performance.now()-begin);maxProjectiles=Math.max(maxProjectiles,world.projectiles.length);if(i%3===0){const t=performance.now(),s=JSON.parse(JSON.stringify(world.snapshot()));wire.push(Buffer.byteLength(JSON.stringify(flightDelta(prior,s))));encoding.push(performance.now()-t);prior=s;}}
  const row={name,actors:100,width:world.width,height:world.height,buildings:world.map.obstacles.length,firstStepMs:+firstStepMs.toFixed(2),step:stats(times),snapshot:stats(encoding),meanDeltaBytes:Math.round(wire.reduce((a,b)=>a+b,0)/wire.length),maxProjectiles};results.push(row);console.log(JSON.stringify(row));
 }
 fs.mkdirSync('tmp/performance',{recursive:true});fs.writeFileSync('tmp/performance/'+(process.argv[2]||'current')+'.json',JSON.stringify({node:process.version,results},null,2));
}
