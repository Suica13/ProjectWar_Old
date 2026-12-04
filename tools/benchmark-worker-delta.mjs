import fs from 'node:fs';
import assert from 'node:assert/strict';
import {World,wireActorKey} from '../public/simulation.js';
import {stateDelta} from '../public/state-stream.js';
import {restoreWorkerState} from '../public/worker-state.js';
import {NEWCITY_MAP} from '../public/newcity-map.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
let seed=123;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const world=new World(data,false,NEWCITY_MAP);
world.aiSeed=123; world.finishMatch=()=>{};
for(let i=0;i<100;i++){const a=world.add('test'+i,true,NEWCITY_MAP.width/2+(i%10-5)*120,NEWCITY_MAP.height/2+(Math.floor(i/10)-5)*120,'RGM_79_G');a.team=i%2;a.hp=1e8;}
let prev=structuredClone(world.snapshot({borrowed:true}));const times=[[],[]];
for(let tick=0;tick<360;tick++){world.step(1/60);const deltas=[];for(const fast of (tick%2?[0,1]:[1,0])){
 const t=performance.now();const state=world.snapshot({borrowed:true,forWorkerDelta:!!fast});deltas[fast]=stateDelta(prev,state,null,fast?wireActorKey:null);
 if(tick>=60)times[fast].push(performance.now()-t);
}assert.deepEqual(deltas[0],deltas[1]);prev=restoreWorkerState(prev,structuredClone(deltas[1]));}
console.log(times.map(arr=>{arr.sort((a,b)=>a-b);return {mean:arr.reduce((a,b)=>a+b)/arr.length,p50:arr[150],p95:arr[285]}}))
