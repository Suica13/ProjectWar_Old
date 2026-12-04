// Supply the UMD bundle from flatbush@4.5.0 as a .cjs file.
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {interestSnapshot} from '../public/interest.js';

assert.ok(process.argv[2],'Pass a Flatbush UMD .cjs bundle');
const {default:Flatbush}=await import(pathToFileURL(path.resolve(process.argv[2])));
let seed=71931;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function indexShots(shots){
 const tree=new Flatbush(shots.length+shots.reduce((n,p)=>n+!!p.groundTarget,0));
 const owners=new Map(),indices=[],flags=new Uint32Array(shots.length);
 for(const [i,p] of shots.entries()){
  const pad=p.speed*.25;
  indices[tree.add(p.x-pad,p.y-pad,p.x+pad,p.y+pad)]=i;
  if(p.groundTarget){const {x,y}=p.groundTarget;indices[tree.add(x,y,x,y)]=i;}
  if(!owners.has(p.owner))owners.set(p.owner,[]);owners.get(p.owner).push(i);
 }
 tree.finish();let stamp=0;
 return (view,id)=>{
  const x=view.width/2+1024,y=view.height/2+1024,found=[];++stamp;
  function add(i){if(flags[i]!==stamp){flags[i]=stamp;found.push(i);}}
  for(const slot of tree.search(view.x-x,view.y-y,view.x+x,view.y+y))add(indices[slot]);
  for(const i of owners.get(id)||[])add(i);
  return found.sort((a,b)=>a-b).map(i=>shots[i]);
 };
}
const rows=[];
for(const pattern of ['clustered','dispersed'])for(const clients of [50,100])for(const shots of [32,128,512,2048]){
 const dim=pattern==='clustered'?3900:22000,views=Array.from({length:clients},()=>({x:rand()*dim,y:rand()*dim,width:4000,height:2400}));
 const snapshot={projectiles:Array.from({length:shots},(_,id)=>({id,x:rand()*dim,y:rand()*dim,speed:rand()*2200,owner:id%clients,groundTarget:id%11===0?{x:rand()*dim,y:rand()*dim}:null}))};
 const index=indexShots(snapshot.projectiles);
 for(const [i,v] of views.entries())assert.deepEqual(index(v,i),interestSnapshot(snapshot,v,i).projectiles);
 function bench(indexed){const rounds=20,start=performance.now();let seen=0;
  for(let k=0;k<rounds;k++){const fn=indexed?indexShots(snapshot.projectiles):(v,i)=>interestSnapshot(snapshot,v,i).projectiles;
   for(const [i,v] of views.entries())seen+=fn(v,i).length;}
  return {ms:(performance.now()-start)/rounds,seen};
 }
 bench(false);bench(true);const samples=[false,true,true,false].map(v=>bench(v));assert.ok(samples.every(s=>s.seen===samples[0].seen));
 rows.push({pattern,clients,shots,linearMs:(samples[0].ms+samples[3].ms)/2,flatbushMs:(samples[1].ms+samples[2].ms)/2});
}
console.log(JSON.stringify({seed:71931,lib:'flatbush@4.5.0',includeRebuild:true,rows},null,2));

