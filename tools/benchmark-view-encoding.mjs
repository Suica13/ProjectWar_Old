// Run against a checkout of the reference state-stream.js.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createViewPatchEncoder} from '../public/state-stream.js';
import {interestSnapshot} from '../public/interest.js';
import {benchmarkWorld} from './battle-fixture.js';

assert.ok(process.argv[2], 'Pass the reference state-stream.js path');
const {flightDelta}=await import(pathToFileURL(path.resolve(process.argv[2])));
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json','utf8'));
const seed=structuredClone(benchmarkWorld(data,true,false).snapshot());
seed.events=[];
const results=[];
for(const clients of [50,100]){
 const actors=seed.actors.slice(0,clients);
 const cameras=actors.map(a=>({x:a.x,y:a.y,width:3800,height:2200}));
 const initial={...seed,actors,projectiles:Array.from({length:10*clients},(_,i)=>({
  id:i+1,owner:actors[i%clients].id,angle:0,speed:500,life:10,
  x:100+(i%40)*450,y:100+Math.floor(i/40)*900,target:i%3===0?actors[2].id:null
 }))};
 const views=snapshot=>cameras.map((view,i)=>interestSnapshot(snapshot,view,actors[i].id));
 let previous=views(initial);
 const timings={baseline:[],candidate:[]},sizes=[];
 for(let tick=1;tick<=48;tick++){
  const next=structuredClone(initial);
  next.time+=tick*.05;
  for(const a of next.actors){a.x+=tick*3;a.aimX=200+tick;}
  for(const p of next.projectiles){p.x+=tick*25;p.life-=tick*.05;}
  const current=views(next),wires={};
  for(const mode of (tick%2?['baseline','candidate']:['candidate','baseline'])){
   const start=performance.now(),cachedActors=new WeakMap(),encode=createViewPatchEncoder(next);
   const output=mode==='candidate'
    ?current.map((v,i)=>encode(previous[i],v.projectiles))
    :current.map((v,i)=>JSON.stringify(flightDelta(previous[i],v,cachedActors)));
   if(tick>8)timings[mode].push(performance.now()-start);
   wires[mode]=output;
  }
  assert.deepEqual(wires.candidate,wires.baseline);
  sizes.push(wires.candidate.reduce((n,s)=>n+Buffer.byteLength(s),0));
  previous=current;
 }
 const distribution=values=>{
  const sorted=values.slice().sort((a,b)=>a-b);
  return {medianMs:sorted[Math.ceil(sorted.length*.5)-1],p95Ms:sorted[Math.ceil(sorted.length*.95)-1],values};
 };
 results.push({clients,projectiles:initial.projectiles.length,byteIdenticalBroadcasts:sizes.length,
  bytesPerBroadcast:sizes.reduce((n,v)=>n+v,0)/sizes.length,baseline:distribution(timings.baseline),candidate:distribution(timings.candidate)});
}
console.log(JSON.stringify(results,null,2));
