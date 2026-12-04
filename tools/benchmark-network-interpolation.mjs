import assert from 'node:assert/strict';
import fs from 'node:fs';
import {performance} from 'node:perf_hooks';
import {SnapshotTimeline as Current} from '../public/network-motion.js';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
assert.ok(process.argv[2],'Pass the reference network-motion.js path');
const {SnapshotTimeline:Previous}=await import(pathToFileURL(resolve(process.argv[2])));
import {World} from '../public/simulation.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
const w=new World(data,false);const sample=w.add('test',false,0,0,'MS_06F');
const results=[];
for(const count of [20,50,100]){
 const packets=Array.from({length:65},(_,tick)=>({time:tick*.05,actors:Array.from({length:count},(_,i)=>({
  ...sample,id:'u'+i,x:i*30+tick*2,y:i*20+tick,unitId:i===3&&tick%25>15?'MS_09':'MS_06F',hp:i===1&&tick%16<4?0:100,
  angle:Math.sin(tick*.2)*3.1,moveAngle:tick*.025,vx:40,vy:20,boostAge:tick*.02,boosting:tick%20>4,
  turretAngles:i%7===0?{front:tick*.02,rear:Math.sin(tick*.09)*3.14}:undefined
 }))}));
 function replay(type,check){
  const timeline=new type(),reference=check?new Previous():null;
  let tick=0,checksum=0,frames=0;
  const t=performance.now();
  for(let now=0;now<=3250;now+=1000/120){
   while(tick<packets.length&&50*tick+[0,8,3,11][tick%4]<=now){
    timeline.push(packets[tick],now);reference?.push(packets[tick],now);tick++;
   }
   const frame=timeline.sample(now,true);if(!frame)continue;
   if(check)assert.deepEqual(frame,reference.sample(now,false));
   checksum+=frame.actors[count-1].x;frames++;
  }
  return {ms:(performance.now()-t),checksum,frames};
 }
 replay(Current,true);
 const values=[[],[]];
 for(let rep=0;rep<10;rep++)for(const i of rep%2?[1,0]:[0,1]){
  const result=replay(i?Current:Previous,false);
  if(rep>=2)values[i].push(result.ms/result.frames);
 }
 const median=a=>a.slice().sort((x,y)=>x-y)[3];
 results.push({count,msPerFrame:values,median:values.map(median)});
}
console.log(JSON.stringify(results));
